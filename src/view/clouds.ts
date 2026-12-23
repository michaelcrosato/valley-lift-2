import {
  LinearFilter,
  MirroredRepeatWrapping,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGL3DRenderTarget,
  type RenderTargetOptions,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { through, type Daylight } from './daylight.ts';
import { AIR, FRAME, NOISE, SKY } from './glsl/common.ts';
import { Pass, picture, type Uniforms } from './pass.ts';
import type { Quality } from './quality.ts';

/** Cells along one side of the block of noise that clouds are cut from. */
const BLOCK = 128;

/** Heaps of balls in four sizes that repeat, a slice at a time. Each value is highest in the middle of a ball. */
const NOISE_BLOCK = /* glsl */ `
out vec4 o;
uniform float uSlice;
vec3 hash33(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  q = (q.x ^ q.y ^ q.z) * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(q) * (1.0 / 4294967295.0);
}
float balls(vec3 p, float n) {
  p *= n;
  vec3 i = floor(p), f = p - i;
  float d = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = vec3(x, y, z), r = c + hash33(mod(i + c + n, n) + n * 7.0) - f;
    d = min(d, dot(r, r));
  }
  return 1.0 - d;
}
void main() {
  vec3 p = vec3(vUv, uSlice);
  o = vec4(balls(p, 4.0), balls(p, 8.0), balls(p, 16.0), balls(p, 32.0));
}
`;

/**
 * Clouds as solid things, in metres. Each is a cluster of domes standing on one flat floor, where the damp in the rising
 * air condenses, with balls of every size growing out of them. `cloudIn` says how far inside one a place is.
 */
export const CLOUD_SHAPE = /* glsl */ `
uniform sampler3D uCloudNoise;
uniform float uCover, uDense;
uniform vec2 uCloudsEye;
const float TOP = 3150.0;
// The furthest a billow stands out from its dome.
const float BULGE = 210.0;
// One size of dome. Gives metres inside in x, and how high the nearest dome is in y.
void domes(vec3 p, float cell, float crowd, float seed, inout vec2 best) {
  vec2 g = p.xz / cell, i = floor(g);
  for (int k = 0; k < 9; k++) {
    vec2 c = i + vec2(k % 3 - 1, k / 3 - 1);
    vec3 h = hash32(c + seed);
    float wide = cell * crowd * mix(0.25, 1.0, h.z * h.z), high = wide * mix(0.5, 1.15, crowd * fract(h.z * 7.31));
    vec3 q = vec3((c + 0.1 + 0.8 * h.xy - g) * cell, 0.0).xzy;
    q.y = p.y - CLOUD_BASE;
    vec3 r = vec3(wide, high, wide), e = q / r;
    float d = (1.0 - dot(e, e)) / max(2.0 * length(e / r), 1.0 / wide);
    if (d > best.x) best = vec2(d, high);
  }
}
vec2 cloudHeap(vec3 p) {
  float a = textureLod(uNoise, p.xz / 27000.0 + 0.37, 0.0).r, b = textureLod(uNoise, p.xz / 8300.0 + 0.11, 0.0).g;
  float crowd = a * 0.6 + b * 0.4 - (1.0 - uCover);
  vec2 best = vec2(-400.0, 1.0);
  if (crowd > -0.05) domes(p, 1900.0, sat(crowd * 2.0 + 0.1) * 0.85, 3.7, best);
  if (crowd > -0.1) domes(p, 640.0, sat(crowd * 2.2 + 0.22) * 0.75, 91.3, best);
  return best;
}
// How deep in a crease between billows the last place asked about was, 0 to 1.
float crease;
// The same with its surface: large balls, and with more than 1 step also the small ones.
float cloudIn(vec3 p, vec2 heap, int steps) {
  float up = p.y - CLOUD_BASE;
  vec4 e = textureLod(uCloudNoise, p / 2300.0 + 0.3, 0.0) - 0.66;
  float size = min(1.0, heap.y / 520.0);
  float bump = e.r * 400.0 + e.g * 270.0 + e.b * 160.0 + e.a * 85.0;
  if (steps > 1) {
    vec4 f = textureLod(uCloudNoise, p.zxy / 530.0, 0.0) - 0.66;
    bump += f.g * 80.0 + f.b * 46.0 + f.a * 24.0;
  }
  crease = sat(0.42 - e.g * 0.8 - e.b * 0.7 - e.a * 0.5);
  // Underneath it is nearly flat, and frayed where scraps hang down.
  float d = heap.x + bump * mix(0.35, 1.0, size) * smoothstep(-20.0, 220.0 * size, up);
  return min(d, up * 1.1 + e.r * 60.0 + e.g * 110.0 + e.b * 70.0 - 15.0);
}
`;

const CLOUDS = /* glsl */ `
out vec4 o;
uniform vec3 uAmbient[6];
// What arrives of the light in the middle of the clouds, and far above them.
uniform vec3 uCloudCast, uIceCast;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.01) { o = vec4(0.0); return; }
  float el = max((1.0 - sqrt(max(1.0 - 4.0 * CLOUD_BEND * (1.0 - r), 0.0))) / (2.0 * CLOUD_BEND), 0.004);
  vec2 around = normalize(q + 1e-6) * cos(el);
  vec3 d = vec3(around.x, sin(el), around.y);
  // Distance to the cloud layer over a round earth.
  vec3 eye = vec3(0.0, RG * 1000.0 + 120.0, 0.0);
  float t0 = hitSphere(eye, d, RG * 1000.0 + CLOUD_BASE), t1 = hitSphere(eye, d, RG * 1000.0 + TOP);
  float end = t0 + min(t1 - t0, 24000.0);
  float t = t0 + 20.0 * dither(gl_FragCoord.xy);
  vec3 L = vec3(0.0); float T = 1.0, seen = 0.0, seenW = 0.0;
  float c = dot(d, uSun);
  float ph = mix(phaseMie(c) * 0.55, 1.0 / (4.0 * PI), 0.45) + 0.05 * pow(sat(c), 24.0);
  vec3 sunIn = uCloudCast * PI;
  for (int i = 0; i < STEPS && t < end; i++) {
    vec3 w = eye + d * t;
    vec3 p = vec3(w.x + uCloudsEye.x, length(w) - RG * 1000.0, w.z + uCloudsEye.y);
    vec2 heap = cloudHeap(p);
    // Clear air: go as far as the nearest cloud could be.
    float ds = max(13.0, t * 0.0021);
    if (heap.x < -BULGE - 40.0) { t += max(-heap.x - BULGE, ds); continue; }
    float in0 = cloudIn(p, heap, 2);
    if (in0 <= 0.0) { t += max(-in0 * 0.55, ds * 0.6); continue; }
    float fold = crease;
    float dens = min(1.0, in0 / mix(110.0, 34.0, sat(heap.y / 520.0)));
    float od = 0.0, s = 20.0;
    vec3 l = p + uSun * s * (dither(gl_FragCoord.yx + float(i) * 5.588) - 0.5);
    for (int k = 0; k < 6; k++) {
      l += uSun * s;
      vec2 hl = cloudHeap(l);
      od += sat((k < 4 ? cloudIn(l, hl, k < 1 ? 2 : 1) : hl.x) / (55.0 + s * 0.6)) * s;
      s *= 1.9;
    }
    od *= uDense;
    // Light that has bounced about inside gets much further than light that comes straight, and out on every side.
    float glow = 0.13 * exp(-od * 0.2) + 0.035 * exp(-od * 0.03);
    float h = sat((p.y - CLOUD_BASE) / 900.0);
    vec3 amb = mix(uAmbient[3] * 0.8, uAmbient[2], 0.3 + 0.7 * h) * (0.26 + 0.5 * h);
    vec3 S = (sunIn * (ph * exp(-od) + glow) + amb) * (1.1 - 0.62 * fold);
    float st = exp(-dens * uDense * ds);
    L += T * S * (1.0 - st);
    seen += t * T * (1.0 - st); seenW += T * (1.0 - st);
    T *= st;
    if (T < 0.01) { T = 0.0; break; }
    t += ds;
  }
  // Far clouds sink into the haze.
  float km = seenW > 0.0 ? seen / seenW / 1000.0 : 0.0;
  float clear = exp(-km * 0.028 * (0.6 + 0.4 * uHaze));
  float a = 1.0 - T;
  L = L * clear + skyAt(vec3(d.x, max(d.y, 0.02), d.z)) * a * (1.0 - clear);
  // Ice far above, combed into long soft threads by the wind.
  vec2 hi = mat2(0.86, 0.5, -0.5, 0.86) * d.xz / max(d.y, 0.05) * 9000.0;
  vec2 bend = hi / 31000.0;
  hi += uCloudsEye.yx + 5200.0 * vec2(sin(bend.y * 1.7 + 2.0 * sin(bend.x)), sin(bend.x * 1.3 + 1.0 + 1.5 * sin(bend.y * 0.8)));
  float where = smoothstep(0.4, 0.9, textureLod(uNoise, hi / vec2(118000.0, 66000.0) + 0.21, 0.0).r);
  float thread = textureLod(uNoise, hi / vec2(94000.0, 21000.0), 1.0).g * 0.55 + textureLod(uNoise, hi / vec2(151000.0, 17000.0) + 0.4, 1.0).b * 0.45;
  float ice = where * smoothstep(0.3, 1.0, thread) * 0.42 * smoothstep(0.02, 0.3, d.y);
  vec3 iceL = uIceCast * PI * (0.07 + 0.4 * phaseMie(c)) + uAmbient[2] * 0.2;
  L += iceL * ice * (1.0 - a);
  a += ice * (1.0 - a);
  o = vec4(L, a);
}
`;

/** How much sun gets past the clouds, on a flat map at the height of their floors, looking along the light. */
export const CLOUD_SHADE = /* glsl */ `
out vec4 o;
void main() {
  vec3 p = vec3(uCloudsEye + (vUv - 0.5) * SHADE_SIZE, 0.0).xzy;
  p.y = CLOUD_BASE + 1.0;
  float od = 0.0;
  for (int i = 0; i < 90 && p.y < TOP && od < 4.0; i++) {
    vec2 heap = cloudHeap(p);
    float ds = 45.0;
    if (heap.x < -BULGE - 40.0) ds = max(-heap.x - BULGE, ds);
    else od += sat(cloudIn(p, heap, 1) / 60.0) * ds * uDense;
    p += uSun * ds;
  }
  o = vec4(exp(-od));
}
`;

/** Lets one map of shadows turn into the next. Each has its own middle. */
const SHADE_FADE = /* glsl */ `
out vec4 o;
uniform sampler2D uFrom, uTo;
uniform vec3 uShift; // from one middle to the other, as a share of the map, and how far along
void main() { o = vec4(mix(texture(uFrom, vUv + uShift.xy).r, texture(uTo, vUv).r, uShift.z)); }
`;

/** Metres along one side of the map of cloud shadows. The land is half as wide, and the light falls at a slant. */
const SHADE_SIZE = 16384;
/** Pixels along one side of that map, and how many rows of it are drawn in one go. All of it at once would be felt. */
const SHADE_PIXELS = 512;
const SHADE_ROWS = 8;
/** Rows of the sky drawn in one go: while everything is waiting for it, and at leisure. */
const RUSH = 32;
const LEISURE = 4;
/** How far the wind had carried the clouds when the game began: the camp and the way to Sorrel lie in the sun. */
const START = new Vector2(-17200, -4400);
/** Seconds in which one picture gives way to the next, and one map of shadows. */
const FADE = 1.5;
const SHADE_FADES = 2.5;
/** How high the middle of the clouds and the ice above them are, km. */
const MIDDLE = 2.2;
const ICE = 9;
/** Radians the sun goes on before the shadows of the clouds are worked out again. They get another outline then. */
const TURNED = 0.01;

interface Drawn {
  readonly picture: WebGLRenderTarget;
  /** Where the eye was, among the clouds, in metres east and south. */
  readonly at: Vector2;
  /** The way to the sun or the moon, and how much light there was up there. */
  readonly sun: Vector3;
  readonly light: Vector3;
}

/** A picture that is drawn a few rows at a time. */
const slowly = (n: number, o: RenderTargetOptions = {}): Drawn => {
  const t = picture(n, n, o);
  t.scissorTest = true;
  return { picture: t, at: new Vector2(), sun: new Vector3(0, 1, 0), light: new Vector3(1, 1, 1) };
};
const shadeMap = (): Drawn =>
  slowly(SHADE_PIXELS, {
    type: UnsignedByteType,
    format: RedFormat,
    wrapS: MirroredRepeatWrapping,
    wrapT: MirroredRepeatWrapping,
  });

/**
 * The clouds, as pictures of the whole sky. There are two: while one is up, the other is drawn a few rows a frame from
 * where the eye is by then, and takes over when it is done. So clouds pass overhead, drift with the wind and follow the
 * sun without ever costing much in one frame. A picture is drawn in the light there was when it was begun. By the time it
 * is up that has changed a little, so all of it is made lighter or darker as the light goes on.
 */
export class Clouds {
  /** The wind up there, m/s east and south. */
  readonly wind = new Vector2();
  readonly #uniforms: Uniforms;
  readonly #daylight: Daylight;
  /** The light the picture that is being drawn is drawn in. */
  readonly #sun = new Vector3();
  readonly #ambient = Array.from({ length: 6 }, () => new Vector3());
  readonly #cast = new Vector3();
  readonly #ice = new Vector3();
  /** The way to the light for the map of shadows that is being drawn. */
  readonly #slope = new Vector3();
  readonly #now = new Vector3();
  readonly #block = new WebGL3DRenderTarget(BLOCK, BLOCK, BLOCK, {
    type: UnsignedByteType,
    format: RGBAFormat,
    depthBuffer: false,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
  });
  readonly #slice = { value: 0 };
  readonly #noise: Pass;
  readonly #pass: Pass;
  readonly #shadePass: Pass;
  readonly #size: number;
  /** The picture that is up, and the one before it, which is also the one being drawn. */
  #up: Drawn;
  #next: Drawn;
  /** The same for the map of shadows: the latest one, and the one before it, which is also the one being drawn. */
  #shade = shadeMap();
  #shadeNext = shadeMap();
  /** The one that is used: halfway between those two for a while. */
  readonly #shadeUsed = shadeMap();
  readonly #shadeFrom: { value: Texture | null } = { value: null };
  readonly #shadeTo: { value: Texture | null } = { value: null };
  readonly #shadeShift = { value: new Vector3(0, 0, 1) };
  readonly #shadeFade: Pass;
  #shadeSeconds = 0;
  /** The next row to draw, or -1 while there is nothing to do. */
  #shadeRow = -1;
  /** The map in use is of no use: the light changed, or there is none yet. */
  #stale = true;
  /** Where the picture or map that is being drawn has its middle, among the clouds. */
  readonly #eye = new Vector2();
  /** How far the wind has carried the clouds. */
  readonly #drift = START.clone();
  #row = 0;
  #rush = true;
  #fade = 1;
  #made = false;

  constructor(quality: Quality, uniforms: Uniforms, daylight: Daylight) {
    this.#uniforms = uniforms;
    this.#daylight = daylight;
    this.#size = quality.cloudSize;
    this.#up = slowly(this.#size);
    this.#next = slowly(this.#size);
    this.#block.texture.wrapR = RepeatWrapping;
    Object.assign(uniforms, {
      uCover: { value: 0.46 },
      uDense: { value: 0.05 },
      uClouds: { value: this.#up.picture.texture },
      uCloudsBefore: { value: this.#next.picture.texture },
      uCloudsGone: { value: new Vector4() },
      uCloudsNew: { value: 1 },
      uCloudsTint: { value: new Vector3(1, 1, 1) },
      uCloudsTintBefore: { value: new Vector3(1, 1, 1) },
      uCloudsEye: { value: this.#eye },
      uCloudNoise: { value: this.#block.texture },
      uCloudShade: { value: this.#shadeUsed.picture.texture },
      uCloudShadeAt: { value: new Vector3(0, 0, 1 / SHADE_SIZE) },
    } satisfies Uniforms);
    this.#noise = new Pass('noise for clouds', NOISE_BLOCK, { uSlice: this.#slice });
    const shape = FRAME + NOISE + AIR + SKY + CLOUD_SHAPE;
    const light: Uniforms = {
      uSun: { value: this.#sun },
      uAmbient: { value: this.#ambient },
      uCloudCast: { value: this.#cast },
      uIceCast: { value: this.#ice },
    };
    this.#pass = new Pass('clouds', shape + CLOUDS, { ...uniforms, ...light }, { STEPS: quality.cloudSteps });
    this.#shadePass = new Pass(
      'shadows of clouds',
      shape + CLOUD_SHADE,
      { ...uniforms, uSun: { value: this.#slope } },
      { SHADE_SIZE: `${SHADE_SIZE}.0` },
    );
    this.#shadeFade = new Pass('shadows of clouds, from one map to the next', SHADE_FADE, {
      uFrom: this.#shadeFrom,
      uTo: this.#shadeTo,
      uShift: this.#shadeShift,
    });
  }

  /** The light has changed. Draws the sky again as fast as is decent, and what is up stays until it is done. */
  renew(): void {
    this.#row = 0;
    this.#rush = true;
    this.#stale = true;
  }

  /** How much of a picture that is wanted soon is done. 1 when there is no hurry. */
  get done(): number {
    return this.#rush ? this.#row / this.#size : 1;
  }

  /** How far the picture that is up is out of place, in metres. */
  get astray(): number {
    const gone = this.#uniforms.uCloudsGone!.value as Vector4;
    return Math.hypot(gone.x, gone.y);
  }

  /** How far the sun or the moon has gone on since that picture was drawn, in radians. */
  get aged(): number {
    return this.#up.sun.angleTo(this.#daylight.caster);
  }

  /** Shows the latest picture alone, without fading over from the one before. */
  cut(): void {
    this.#fade = 1;
    this.#place();
  }

  /** Lets the clouds drift, and puts them where they stand as seen from the eye. */
  move(dt: number): void {
    this.#drift.addScaledVector(this.wind, dt);
    this.#fade = Math.min(1, this.#fade + dt / FADE);
    this.#shadeSeconds += dt;
    this.#light(this.#now);
    this.#place();
    this.#placeShade();
  }

  /** Where both pictures belong now, and how much lighter or darker they have to be. */
  #place(): void {
    const u = this.#uniforms;
    const eye = u.uEye!.value as Vector3;
    const { x, y } = this.#drift;
    (u.uCloudsGone!.value as Vector4).set(
      eye.x - x - this.#up.at.x,
      eye.z - y - this.#up.at.y,
      eye.x - x - this.#next.at.x,
      eye.z - y - this.#next.at.y,
    );
    u.uCloudsNew!.value = this.#fade;
    this.#age(u.uCloudsTint!.value as Vector3, this.#up);
    this.#age(u.uCloudsTintBefore!.value as Vector3, this.#next);
  }

  /** How much light there is up there: some of it straight, some of it from the sky. */
  #light(out: Vector3): void {
    const { caster, cast } = this.#daylight;
    const haze = this.#uniforms.uHaze!.value as number;
    through(out, caster.y, MIDDLE, haze).multiply(cast).multiplyScalar(0.8);
    out.addScaledVector((this.#uniforms.uAmbient!.value as Vector3[])[2]!, 0.5);
  }

  #age(out: Vector3, { light }: Drawn): void {
    const { x, y, z } = this.#now;
    const by = (now: number, then: number): number => Math.min(4, Math.max(0.2, now / Math.max(then, 1e-5)));
    out.set(by(x, light.x), by(y, light.y), by(z, light.z));
  }

  #placeShade(): void {
    const at = this.#uniforms.uCloudShadeAt!.value as Vector3;
    at.x = this.#shadeUsed.at.x + this.#drift.x;
    at.y = this.#shadeUsed.at.y + this.#drift.y;
  }

  /** What there is to draw in one frame. */
  work(renderer: WebGLRenderer): void {
    // Somewhere else all at once, as when a game is loaded.
    if (!this.#rush && this.astray > 2500) this.renew();
    if (this.#rush || this.#fade >= 1) this.draw(renderer, this.#rush ? RUSH : LEISURE);
    this.#shadow(renderer);
  }

  /**
   * Draws the map of shadows again when it has drifted too far, or the sun has. It is wide enough to drift a good way
   * before that.
   */
  #shadow(renderer: WebGLRenderer): void {
    const sun = this.#daylight.caster;
    const slant = 1400 / Math.max(sun.y, 0.05);
    const now = this.#uniforms.uCloudShadeAt!.value as Vector3;
    const shift = this.#shadeShift.value;
    if (this.#stale) this.#shadeRow = 0;
    else if (shift.z < 1) this.#mixShade(renderer, Math.min(1, this.#shadeSeconds / SHADE_FADES));
    else if (this.#shadeRow < 0) {
      const off = Math.hypot(now.x - sun.x * slant, now.y - sun.z * slant);
      if (off > 1200 || this.#shade.sun.angleTo(sun) > TURNED) this.#shadeRow = 0;
    }
    if (this.#shadeRow < 0) return;
    const { at, picture } = this.#shadeNext;
    if (this.#shadeRow === 0) {
      this.#prepare(renderer);
      this.#slope.copy(this.#shadeNext.sun.copy(sun));
      at.set(sun.x * slant - this.#drift.x, sun.z * slant - this.#drift.y);
    }
    const rows = this.#stale ? SHADE_PIXELS : SHADE_ROWS;
    this.#eye.copy(at);
    picture.scissor.set(0, this.#shadeRow, SHADE_PIXELS, rows);
    this.#shadePass.draw(renderer, picture);
    this.#shadeRow += rows;
    if (this.#shadeRow < SHADE_PIXELS) return;
    [this.#shade, this.#shadeNext] = [this.#shadeNext, this.#shade];
    this.#shadeRow = -1;
    this.#shadeSeconds = 0;
    this.#mixShade(renderer, this.#stale ? 1 : 0);
    this.#stale = false;
  }

  /** Brings the map that is used up to date: the one before the latest at 0, the latest at 1. */
  #mixShade(renderer: WebGLRenderer, along: number): void {
    const [from, to, used] = [this.#shadeNext, this.#shade, this.#shadeUsed];
    this.#shadeFrom.value = from.picture.texture;
    this.#shadeTo.value = to.picture.texture;
    this.#shadeShift.value.set(to.at.x - from.at.x, to.at.y - from.at.y, along);
    this.#shadeShift.value.x /= SHADE_SIZE;
    this.#shadeShift.value.y /= SHADE_SIZE;
    used.at.copy(to.at);
    this.#shadeFade.draw(renderer, used.picture);
    this.#placeShade();
  }

  /** Draws the next rows of the next picture. True when that finished one everything was waiting for. */
  draw(renderer: WebGLRenderer, rows: number): boolean {
    const { at, picture } = this.#next;
    if (this.#row === 0) {
      this.#prepare(renderer);
      const eye = this.#uniforms.uEye!.value as Vector3;
      at.set(eye.x - this.#drift.x, eye.z - this.#drift.y);
      const { caster, cast } = this.#daylight;
      const haze = this.#uniforms.uHaze!.value as number;
      this.#sun.copy(this.#next.sun.copy(caster));
      through(this.#cast, caster.y, MIDDLE, haze).multiply(cast);
      through(this.#ice, caster.y, ICE, haze).multiply(cast);
      const from = this.#uniforms.uAmbient!.value as Vector3[];
      this.#ambient.forEach((v, i) => v.copy(from[i]!));
      this.#light(this.#next.light);
    }
    this.#eye.copy(at);
    picture.scissor.set(0, this.#row, this.#size, rows);
    this.#pass.draw(renderer, picture);
    this.#row += rows;
    if (this.#row < this.#size) return false;
    [this.#up, this.#next] = [this.#next, this.#up];
    this.#uniforms.uClouds!.value = this.#up.picture.texture;
    this.#uniforms.uCloudsBefore!.value = this.#next.picture.texture;
    this.#row = 0;
    this.#fade = 0;
    this.#place();
    const waited = this.#rush;
    this.#rush = false;
    return waited;
  }

  #prepare(renderer: WebGLRenderer): void {
    if (this.#made) return;
    this.#made = true;
    for (let i = 0; i < BLOCK; i++) {
      this.#slice.value = (i + 0.5) / BLOCK;
      this.#noise.draw(renderer, this.#block, i);
    }
    // Until the first picture is done the sky is bare.
    renderer.setClearColor(0, 0);
    for (const { picture } of [this.#up, this.#next]) {
      picture.scissor.set(0, 0, this.#size, this.#size);
      renderer.setRenderTarget(picture);
      renderer.clear();
    }
  }
}
