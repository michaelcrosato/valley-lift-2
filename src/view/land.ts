import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  FloatType,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MirroredRepeatWrapping,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { WORLD_SIZE } from '#world/layout.ts';
import { NOISE_SIZE, noisePicture } from '#world/noise.ts';
import { plotMaps, type PlotMap } from '#world/plots.ts';
import { riverOver } from '#world/river.ts';
import type { Site } from '#world/site.ts';
import type { Terrain } from '#world/terrain.ts';
import { paintMark, YARD } from '#world/yard.ts';
import { LAND } from './glsl/common.ts';
import { Pass, picture, type Uniforms } from './pass.ts';

const noiseTexture = (): DataTexture => {
  const t = new DataTexture(noisePicture(), NOISE_SIZE, NOISE_SIZE, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

const halfTexture = (values: Float32Array, n: number): DataTexture => {
  const half = new Uint16Array(values.length);
  for (let i = 0; i < values.length; i++) half[i] = DataUtils.toHalfFloat(values[i]!);
  const t = new DataTexture(half, n, n, RedFormat, HalfFloatType);
  t.wrapS = t.wrapT = MirroredRepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
};

const maskTexture = (data: Uint8Array<ArrayBuffer>, n: number): DataTexture => {
  const t = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = MirroredRepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

/** Numbers to be read one by one, never mixed. */
const numbers = (m: PlotMap): DataTexture => {
  const type = m.data instanceof Float32Array ? FloatType : UnsignedByteType;
  const t = new DataTexture(m.data, m.width, m.height, RGBAFormat, type);
  t.magFilter = t.minFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
};

/**
 * How high the shade of the hills reaches, and how far away the hill is that throws it. The first step looks one cell
 * toward the light: the shade of what stands there reaches as high as that is, less what the light falls on the way. Every
 * step after that looks twice as far, and counts the shade that was already found there. So ten steps see a thousand
 * cells far.
 */
const SHADE = /* glsl */ `
out vec4 o;
uniform sampler2D uFound;
uniform vec2 uStride; // cells to look ahead, east and south
uniform vec2 uFall;   // how many metres the light falls over that, less than nothing, and how many metres that is
void main() {
  #ifdef FIRST
  o = vec4(vec2(landHeight((vUv - 0.5) * LAND_SIZE + uStride * CELL), 0.0) + uFall, 0.0, 1.0);
  #else
  vec2 here = texture(uFound, vUv).rg, there = texture(uFound, vUv + uStride * CELL / LAND_SIZE).rg + uFall;
  o = vec4(here.r > there.r ? here : there, 0.0, 1.0);
  #endif
}
`;
/** The land is drawn in tiles of this many squares a side. */
export const QUADS = 32;
/** Side of the smallest tile in metres. Its squares match the height map. */
export const LEAF = 128;
/** How high a wood stands, for whatever sees the land from afar. */
const WOOD = 15;
/** Steps that look on. More would see past the other end of the map. */
const STEPS = 10;
/** Pictures between two of these steps, and the least the light has to turn before it is worth starting over, radians. */
const PAUSE = 3;
const TURNED = 2e-4;
/** Seconds a round may take while hours go by like seconds, however few pictures there are in one. */
const HURRY = 0.05;
/** How many metres light falls on a metre of its way. Lower than this, and shade would be longer than the map is wide. */
const steepness = ({ x, y, z }: Vector3): number => Math.max(-0.06, y / Math.hypot(x, z));

/** So many things can lie on the grass at once. */
export const PRESSES = 4;
/** Something flat that lies on the grass: its middle, the compass heading of its long side, and its size in metres. */
export interface Lies {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly wide: number;
  readonly long: number;
}

/** The land as the graphics card sees it: heights, slopes, masks, the river's level and the shade of the hills. */
export class Land {
  readonly terrain: Terrain;
  readonly #uniforms: Uniforms;
  readonly #first: Pass;
  readonly #further: Pass;
  readonly #stride = { value: new Vector2() };
  readonly #fall = { value: new Vector2() };
  readonly #found: { value: Texture | null } = { value: null };
  /** The one in use, and two to work in. */
  #shades: [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget];
  /** The way to the light the shade in use belongs to, and the one that is being worked out. */
  readonly #sun = new Vector3();
  readonly #next = new Vector3();
  /** Which step comes next. 0 while there is nothing to do. */
  #step = 0;
  #pause = 0;
  /** The nearest place, if any was near yet. */
  place: Site | undefined;
  /** Counts how often the ground was painted anew, for whatever keeps a copy of what lies on it. */
  painted = 0;
  readonly #pressed = new Map<string, Lies>();
  /** The place being painted, and how many of its marks are done. */
  #yard: { site: Site; done: number; pixels: Uint8Array<ArrayBuffer> } | undefined;

  /** `reach` is how far a tile is good for, in lengths of its side. Then one twice as big takes over. */
  constructor(terrain: Terrain, renderer: WebGLRenderer, uniforms: Uniforms, reach: number) {
    this.terrain = terrain;
    this.#uniforms = uniforms;
    const { n, m } = terrain;

    const height = new DataTexture(terrain.heights, n, n, RedFormat, FloatType);
    height.magFilter = height.minFilter = NearestFilter;
    height.needsUpdate = true;
    uniforms.uHeight = { value: height };
    uniforms.uTiles = { value: new Vector2(LEAF / QUADS, LEAF * reach) };
    uniforms.uNoise = { value: noiseTexture() };
    uniforms.uMasks = { value: maskTexture(terrain.masks, m) };
    uniforms.uTint = { value: maskTexture(terrain.tint, m) };
    uniforms.uLevel = { value: Land.#levels() };
    const ways = new DataTexture(terrain.ways, m, m, RGBAFormat, UnsignedByteType);
    ways.wrapS = ways.wrapT = MirroredRepeatWrapping;
    // No smaller copies: an average of distances is not the distance to anything.
    ways.magFilter = ways.minFilter = LinearFilter;
    ways.needsUpdate = true;
    uniforms.uWays = { value: ways };
    const { rows, blocks, strips } = plotMaps();
    uniforms.uPlotRows = { value: numbers(rows) };
    uniforms.uPlotBlocks = { value: numbers(blocks) };
    uniforms.uPlotStrips = { value: numbers(strips) };
    uniforms.uYard = { value: maskTexture(new Uint8Array(4), 1) };
    uniforms.uYardAt = { value: new Vector3() };
    uniforms.uFlowerAt = { value: new Vector4() };
    uniforms.uPresses = { value: 0 };
    uniforms.uPress = { value: Array.from({ length: PRESSES }, () => new Vector4()) };
    uniforms.uPressHalf = { value: Array.from({ length: PRESSES }, () => new Vector2()) };
    uniforms.uFlowerLow = { value: new Vector3() };
    uniforms.uFlowerHigh = { value: new Vector3() };

    const slope = new WebGLRenderTarget(n, n, {
      type: HalfFloatType,
      format: RGFormat,
      depthBuffer: false,
      generateMipmaps: true,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      wrapS: MirroredRepeatWrapping,
      wrapT: MirroredRepeatWrapping,
      anisotropy: 8,
    });
    uniforms.uSlope = { value: null };
    const pass = new Pass(
      'land slope',
      `${LAND}
      out vec4 o;
      void main() {
        ivec2 i = ivec2(gl_FragCoord.xy);
        #define H(x, y) landTexel(i + ivec2(x, y))
        float l = H(-1, -1) + 2.0 * H(-1, 0) + H(-1, 1), r = H(1, -1) + 2.0 * H(1, 0) + H(1, 1);
        float u = H(-1, -1) + 2.0 * H(0, -1) + H(1, -1), d = H(-1, 1) + 2.0 * H(0, 1) + H(1, 1);
        o = vec4(vec2(r - l, d - u) / (8.0 * LAND_SIZE / float(LAND_N)), 0.0, 1.0);
      }`,
      uniforms,
    );
    pass.draw(renderer, slope);
    pass.dispose();
    uniforms.uSlope.value = slope.texture;

    // How high everything stands, and the highest close around it. Averaged alone, a strip of trees would sink into its
    // fields in the smaller copies.
    const tops = picture(n >> 1, n >> 1, {
      format: RGFormat,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      wrapS: MirroredRepeatWrapping,
      wrapT: MirroredRepeatWrapping,
    });
    uniforms.uTops = { value: null };
    const stand = new Pass(
      'tops',
      `${LAND}
      out vec4 o;
      float top(vec2 uv) { return landHeight((uv - 0.5) * LAND_SIZE) + smoothstep(0.25, 0.7, texture(uMasks, uv).r) * WOOD; }
      void main() {
        o = vec4(vec2(top(vUv)), 0.0, 1.0);
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) o.g = max(o.g, top(vUv + vec2(x, y) * CELL));
      }`,
      uniforms,
      { WOOD: WOOD.toFixed(1), CELL: (2 / n).toFixed(8) },
    );
    stand.draw(renderer, tops);
    stand.dispose();
    uniforms.uTops.value = tops.texture;

    const shade = (): WebGLRenderTarget =>
      picture(m, m, { format: RGFormat, wrapS: MirroredRepeatWrapping, wrapT: MirroredRepeatWrapping });
    this.#shades = [shade(), shade(), shade()];
    uniforms.uShade = { value: this.#shades[0].texture };
    uniforms.uShadeFall = { value: 0 };
    const own = { ...uniforms, uFound: this.#found, uStride: this.#stride, uFall: this.#fall };
    const cell = { CELL: (WORLD_SIZE / m).toFixed(1) };
    this.#first = new Pass('shade of the hills', LAND + SHADE, own, { ...cell, FIRST: 1 });
    this.#further = new Pass('shade of the hills, further', LAND + SHADE, own, cell);
  }

  /** Nothing stands upright under this, as long as it is there. `undefined` lets the grass come up again. */
  press(id: string, what: Lies | undefined): void {
    if (this.#pressed.get(id) === what) return;
    if (what) this.#pressed.set(id, what);
    else this.#pressed.delete(id);
    const u = this.#uniforms;
    const all = [...this.#pressed.values()].slice(0, PRESSES);
    u.uPresses!.value = all.length;
    all.forEach(({ x, z, heading, wide, long }, i) => {
      (u.uPress!.value as Vector4[])[i]!.set(x, z, Math.cos(heading), Math.sin(heading));
      (u.uPressHalf!.value as Vector2[])[i]!.set(wide / 2, long / 2);
    });
    this.painted++;
  }

  /**
   * Shows the ground around a place in detail: every path, rut and puddle. Call it each frame with the nearest place.
   * It paints one mark a call, so flying up to a place costs no visible pause. `all` paints the lot at once. The flower
   * that grows around it goes with it.
   */
  tend(site: Site, n: number, all = false): void {
    this.place = site;
    const marks = site.marks ?? [];
    if (this.#yard?.site !== site) {
      this.#yard = { site, done: 0, pixels: new Uint8Array(n * n * 4) };
      (this.#uniforms.uYardAt!.value as Vector3).z = 0;
      const f = site.flower;
      (this.#uniforms.uFlowerAt!.value as Vector4).set(site.x, site.z, f?.from ?? 0, f?.to ?? 0);
      (this.#uniforms.uFlowerLow!.value as Vector3).fromArray(f?.low ?? [0, 0, 0]);
      (this.#uniforms.uFlowerHigh!.value as Vector3).fromArray(f?.high ?? [0, 0, 0]);
      this.painted++;
    }
    const yard = this.#yard;
    if (yard.done > marks.length) return;
    do {
      const mark = marks[yard.done++];
      if (mark) paintMark(yard.pixels, n, site, mark);
      else {
        const u = this.#uniforms.uYard!;
        (u.value as Texture).dispose();
        const t = maskTexture(yard.pixels, n);
        t.wrapS = t.wrapT = ClampToEdgeWrapping;
        u.value = t;
        (this.#uniforms.uYardAt!.value as Vector3).set(site.x - YARD / 2, site.z - YARD / 2, 1 / YARD);
        yard.pixels = new Uint8Array(0);
        this.painted++;
      }
    } while (all && yard.done <= marks.length);
  }

  /** How high the river stands near every spot. Mist, wet stones and fords read this. */
  static #levels(): Texture {
    const n = 192;
    const out = new Float32Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * WORLD_SIZE;
        const z = ((j + 0.5) / n - 0.5) * WORLD_SIZE;
        out[j * n + i] = riverOver(x, z);
      }
    return halfTexture(out, n);
  }

  /** Works out the shade of the hills for a light, all at once. */
  shade(renderer: WebGLRenderer, sun: Vector3): void {
    this.#next.copy(sun);
    this.#step = 0;
    do this.#look(renderer);
    while (this.#step > 0);
    this.#lower(sun);
  }

  /** The same a step at a time, as the light turns. Call it once a picture, `dt` seconds after the last one. */
  work(renderer: WebGLRenderer, sun: Vector3, dt: number, hurry = false): void {
    if (hurry)
      for (let left = Math.min(1, dt / HURRY); left > 0; left -= 1 / (STEPS + 1)) this.#follow(renderer, sun);
    else if (++this.#pause >= PAUSE) {
      this.#pause = 0;
      this.#follow(renderer, sun);
    }
    this.#lower(sun);
  }

  /** The next step, if there is one to take. */
  #follow(renderer: WebGLRenderer, sun: Vector3): void {
    if (this.#step === 0) {
      if (this.#sun.angleTo(sun) <= TURNED) return;
      this.#next.copy(sun);
    }
    this.#look(renderer);
  }

  /** Between two rounds the shade moves on by itself: the light falls more steeply or less so from where the hill is. */
  #lower(sun: Vector3): void {
    this.#uniforms.uShadeFall!.value = steepness(this.#sun) - steepness(sun);
  }

  #look(renderer: WebGLRenderer): void {
    const { x, z } = this.#next;
    const far = Math.max(Math.abs(x), Math.abs(z));
    // The first two steps look one cell ahead: at the land itself, and at what the first one found there.
    const cells = 2 ** Math.max(0, this.#step - 1);
    this.#stride.value.set(x / far, z / far).multiplyScalar(cells);
    const metres = (Math.hypot(x, z) / far) * cells * (WORLD_SIZE / this.terrain.m);
    this.#fall.value.set(-metres * steepness(this.#next), metres);
    const [, from, to] = this.#shades;
    this.#found.value = from.texture;
    (this.#step === 0 ? this.#first : this.#further).draw(renderer, to);
    this.#shades = [this.#shades[0], to, from];
    if (this.#step++ < STEPS) return;
    this.#step = 0;
    this.#sun.copy(this.#next);
    this.#shades = [to, from, this.#shades[0]];
    this.#uniforms.uShade!.value = to.texture;
  }
}
