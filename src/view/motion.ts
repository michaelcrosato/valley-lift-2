import {
  Matrix4,
  RedFormat,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Box3,
  type DepthTexture,
  type Object3D,
  type PerspectiveCamera,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { Pass, picture, type Uniforms } from './pass.ts';

/** Longest smear each way, as a share of the height of the picture. */
const MOST = 0.022;
/** Faster than this from one picture to the next is not flying but a camera that jumped, m/s. */
const JUMP = 160;
/** Seconds over which the speed of the eye is taken. Shaking is not speed. */
const EASE = 0.07;

/** Something that travels with the eye and stays sharp at any speed: a box in its own axes. */
export interface Riding {
  readonly of: Object3D;
  readonly box: Box3;
}

/**
 * What every pass of the smear knows. Everything in the picture stands still but the eye, so where a spot goes follows from
 * where it is in the picture and how far away: no need to remember the last picture.
 */
const KNOWN = /* glsl */ `
uniform sampler2D uDepth;
uniform vec2 uLens;     // turns depth into one over the metres ahead
uniform vec3 uMoved;    // how far the eye goes while the film is exposed: right and up in half pictures at one metre, ahead
uniform mat4 uRiding;   // from the picture into the box that travels along
uniform int uTows;      // something else travels along behind it, in a box of its own
uniform mat4 uTowed;
uniform float uWide;    // width of the picture over its height
#define MOST ${MOST}
float nearness(vec2 uv) { return uLens.x + uLens.y * texture(uDepth, uv).r; }
/** Which way things go here, and how far each way if they were a metre away. */
vec2 flow(vec2 uv) { return ((uv * 2.0 - 1.0) * uMoved.z - uMoved.xy) * 0.25; }
bool rides(vec2 uv, float near) {
  vec4 p = vec4(uv * 2.0 - 1.0, 1.0, near);
  if (all(lessThan(abs((uRiding * p).xyz), vec3(near)))) return true;
  return uTows > 0 && all(lessThan(abs((uTowed * p).xyz), vec3(near)));
}
`;

/** For the film. Needs `at(uv)`, the picture, and TAPS, how many looks at it a smear may cost. */
export const SMEAR = /* glsl */ `
${KNOWN}
uniform sampler2D uReach;
/** True where the picture was smeared. */
bool smear(vec2 uv, vec2 texel, float chance, inout vec3 c) {
  vec2 f = flow(uv);
  float unit = length(f * vec2(uWide, 1.0));
  if (unit < 1e-5) return false;
  float near = nearness(uv), mine = min(near * unit, MOST), range = max(mine, texture(uReach, uv).r * MOST);
  if (range < texel.y * 0.6) return false;
  // Whatever travels along stays as it is, with the soft edge around it.
  if (rides(uv, near)) return false;
  for (int i = 0; i < 4; i++) {
    vec2 q = uv + vec2(i < 2 ? float(i) * 2.0 - 1.0 : 0.0, i < 2 ? 0.0 : float(i) * 2.0 - 5.0) * texel;
    if (rides(q, nearness(q))) return false;
  }
  vec2 way = f / unit * range;
  vec3 front = vec3(0.0), back = c * 0.5;
  float fronts = 0.0, backs = 0.5;
  for (int i = 0; i < TAPS; i++) {
    float s = (float(i) + chance) / float(TAPS) * 2.0 - 1.0, off = abs(s) * range;
    vec2 q = uv + way * s;
    float n = nearness(q);
    if (rides(q, n)) continue;
    // Something closer passes over this spot if its own smear is long enough to get here. What is as far or further shows
    // as far as this spot itself is smeared.
    if (n > near * 1.3) { if (min(n * unit, MOST) >= off) { front += at(q); fronts += 1.0; } }
    else if (mine >= off) { back += at(q); backs += 1.0; }
  }
  c = mix(back / backs, front / max(fronts, 1.0), fronts / float(TAPS));
  return true;
}
`;

/** Smears what rushes past close by, as film does. The faster and the closer, the longer. */
export class Motion {
  /** Seconds the film is exposed for each picture. Nothing smears at zero. */
  shutter = 0;
  readonly uniforms: Uniforms;
  /** m/s, east, up and south. */
  readonly speed = new Vector3();
  readonly #was = new Vector3();
  readonly #now = new Vector3();
  readonly #into = new Matrix4();
  readonly #lens = new Matrix4();
  #reach: WebGLRenderTarget | undefined;
  readonly #longest: Pass;

  constructor() {
    this.uniforms = {
      uDepth: { value: null },
      uReach: { value: null },
      uLens: { value: new Vector2() },
      uMoved: { value: new Vector3() },
      uRiding: { value: new Matrix4() },
      uTows: { value: 0 },
      uTowed: { value: new Matrix4() },
      uWide: { value: 1 },
    };
    // The smear of something close reaches beyond its edges. This finds, at a quarter of the size, the longest that gets to
    // each spot, so that the film knows how far to look.
    this.#longest = new Pass(
      'smear: how far',
      `${KNOWN}
      out vec4 o;
      void main() {
        vec2 f = flow(vUv);
        float unit = length(f * vec2(uWide, 1.0)), longest = 0.0;
        vec2 way = f / max(unit, 1e-6) * MOST;
        for (int i = -4; i <= 4; i++) {
          float s = float(i) / 4.0;
          vec2 q = vUv + way * s;
          float n = nearness(q);
          if (rides(q, n)) continue;
          float l = min(n * unit / MOST, 1.0);
          if (l + 0.13 >= abs(s)) longest = max(longest, l);
        }
        o = vec4(longest);
      }`,
      this.uniforms,
    );
  }

  resize(w: number, h: number): void {
    this.#reach?.dispose();
    this.#reach = picture(Math.ceil(w / 4), Math.ceil(h / 4), { type: UnsignedByteType, format: RedFormat });
    this.uniforms.uReach!.value = this.#reach.texture;
    this.uniforms.uWide!.value = w / h;
  }

  /** The eye is here now. Nothing moves while the game is paused, and the picture stays as it was. */
  follow(eye: Vector3, dt: number): void {
    if (dt <= 0) return;
    this.#now.copy(eye).sub(this.#was).divideScalar(dt);
    this.#was.copy(eye);
    if (this.#now.length() > JUMP) this.speed.set(0, 0, 0);
    else this.speed.lerp(this.#now, 1 - Math.exp(-dt / EASE));
  }

  /**
   * Call after the picture is drawn and before the film looks at it. `riding` is what the eye follows, and `towed` what
   * that pulls behind it.
   */
  work(
    renderer: WebGLRenderer,
    depth: DepthTexture,
    camera: PerspectiveCamera,
    aside: number,
    riding: Riding | undefined,
    towed?: Riding,
  ): void {
    const u = this.uniforms;
    if (this.shutter === 0) {
      (u.uMoved!.value as Vector3).set(0, 0, 0);
      return;
    }
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    const wide = tall * camera.aspect;
    const e = camera.matrixWorld.elements;
    const { speed, shutter } = this;
    const ahead = -(speed.x * e[8] + speed.y * e[9] + speed.z * e[10]) * shutter;
    (u.uMoved!.value as Vector3).set(
      ((speed.x * e[0] + speed.y * e[1] + speed.z * e[2]) * shutter) / wide + 2 * aside * ahead,
      ((speed.x * e[4] + speed.y * e[5] + speed.z * e[6]) * shutter) / tall,
      ahead,
    );
    (u.uLens!.value as Vector2).set(1 / camera.near, 1 / camera.far - 1 / camera.near);
    u.uDepth!.value = depth;
    this.#lens.set(wide, 0, -2 * aside * wide, 0, 0, tall, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1);
    this.#follow(u.uRiding!.value as Matrix4, riding, camera);
    this.#follow(u.uTowed!.value as Matrix4, towed, camera);
    u.uTows!.value = towed ? 1 : 0;
    this.#longest.draw(renderer, this.#reach!);
  }

  /** From the picture to the eye's own axes, to the world, to the thing, to its box from −1 to 1. */
  #follow(out: Matrix4, thing: Riding | undefined, camera: PerspectiveCamera): void {
    if (!thing) {
      out.makeScale(1e9, 1e9, 1e9);
      return;
    }
    const { min, max } = thing.box;
    out
      .makeScale(2 / (max.x - min.x), 2 / (max.y - min.y), 2 / (max.z - min.z))
      .multiply(this.#into.makeTranslation(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2))
      .multiply(this.#into.copy(thing.of.matrixWorld).invert())
      .multiply(camera.matrixWorld)
      .multiply(this.#lens);
  }

  dispose(): void {
    this.#reach?.dispose();
    this.#longest.dispose();
  }
}
