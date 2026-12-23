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
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { WORLD_SIZE } from '#world/layout.ts';
import { NOISE_SIZE, noisePicture } from '#world/noise.ts';
import { plotMaps, type PlotMap } from '#world/plots.ts';
import { RIVER_LINE } from '#world/river.ts';
import type { Site } from '#world/site.ts';
import type { Terrain } from '#world/terrain.ts';
import { paintMark, YARD } from '#world/yard.ts';
import { LAND } from './glsl/common.ts';
import { Pass, type Uniforms } from './pass.ts';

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

/** The land as the graphics card sees it: heights, slopes, masks, the river's level and the shade of the hills. */
export class Land {
  readonly terrain: Terrain;
  readonly #uniforms: Uniforms;
  readonly #coarse: Float32Array;
  readonly #m: number;
  /** The nearest place, if any was near yet. */
  place: Site | undefined;
  /** Counts how often the ground was painted anew, for whatever keeps a copy of what lies on it. */
  painted = 0;
  /** The place being painted, and how many of its marks are done. */
  #yard: { site: Site; done: number; pixels: Uint8Array<ArrayBuffer> } | undefined;

  constructor(terrain: Terrain, renderer: WebGLRenderer, uniforms: Uniforms) {
    this.terrain = terrain;
    this.#uniforms = uniforms;
    const { n, m } = terrain;

    const height = new DataTexture(terrain.heights, n, n, RedFormat, FloatType);
    height.magFilter = height.minFilter = NearestFilter;
    height.needsUpdate = true;
    uniforms.uHeight = { value: height };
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

    // Heights at the resolution of the shade map.
    this.#m = m;
    this.#coarse = new Float32Array(m * m);
    const k = n / m;
    for (let y = 0; y < m; y++)
      for (let x = 0; x < m; x++) {
        const i = y * k * n + x * k;
        this.#coarse[y * m + x] =
          (terrain.heights[i]! +
            terrain.heights[i + 1]! +
            terrain.heights[i + n]! +
            terrain.heights[i + n + 1]!) /
          4;
      }
    uniforms.uShade = { value: halfTexture(new Float32Array(4).fill(-1000), 2) };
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
        let sum = 0;
        let weight = 0;
        // A soft average over the nearest stretch, so the level has no creases far from the water.
        for (let k = 0; k < RIVER_LINE.length; k += 4) {
          const p = RIVER_LINE[k]!;
          const w = 1 / ((p.x - x) ** 2 + (p.z - z) ** 2 + 400) ** 2;
          sum += p.level * w;
          weight += w;
        }
        out[j * n + i] = sum / weight;
      }
    return halfTexture(out, n);
  }

  /**
   * Works out how high the shade of the hills reaches everywhere, by walking the height map away from the sun. Anything
   * above that height is in sunlight.
   */
  shade(sun: Vector3): void {
    const m = this.#m;
    const h = this.#coarse;
    const cell = WORLD_SIZE / m;
    const out = new Float32Array(m * m).fill(-1000);
    const major = Math.max(Math.abs(sun.x), Math.abs(sun.z));
    const sx = sun.x / major;
    const sz = sun.z / major;
    const drop = (Math.hypot(sx, sz) * cell * sun.y) / Math.hypot(sun.x, sun.z);
    const alongX = Math.abs(sun.x) >= Math.abs(sun.z);
    const forward = alongX ? sx > 0 : sz > 0;
    for (let a = 0; a < m; a++) {
      const line = forward ? m - 1 - a : a;
      if (a === 0) continue;
      const from = line + (forward ? 1 : -1);
      for (let b = 0; b < m; b++) {
        const c = Math.min(m - 1.001, Math.max(0, b + (alongX ? sz : sx)));
        const lo = Math.floor(c);
        const f = c - lo;
        const i0 = alongX ? lo * m + from : from * m + lo;
        const i1 = alongX ? (lo + 1) * m + from : from * m + lo + 1;
        const top = Math.max(h[i0]!, out[i0]!) * (1 - f) + Math.max(h[i1]!, out[i1]!) * f;
        out[alongX ? b * m + line : line * m + b] = top - drop;
      }
    }
    (this.#uniforms.uShade!.value as Texture).dispose();
    this.#uniforms.uShade!.value = halfTexture(out, m);
  }
}
