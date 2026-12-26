import { Vector4 } from 'three';
import { clamp01, damp, smoothstep } from '#kernel/index.ts';
import type { Uniforms } from './pass.ts';

/** Seconds in which rain wets the glass, and in which it dries: in the wind of flight, and without any. */
const WETS = 1.6;
const DRIES = [2.6, 9] as const;
/** Air this fast begins to drive the drops outward, and does nothing else any more. Metres a second. */
const DRIVES = [5, 17] as const;

/**
 * Drops on the glass, for the last pass. Standing still they land, sit there, and creep down. In flight the wind drives
 * them out to the sides, faster the closer they get. Seen through one, everything stands on its head.
 */
export const LENS = /* glsl */ `
uniform vec4 uBeads; // how wet the glass is, how much the wind drives the drops, and how far they have been driven and crept
// The drop that sits in one cell of the glass for a while, and then in another corner of it. Cells are so many times as
// tall as they are wide, and drops go up them. Writes where in it a pixel is, and how much of that it covers. They are too
// close to the lens to be sharp.
void drop(vec2 g, float tall, float tail, float rate, float wet, mat2 back, inout vec3 look) {
  vec2 i = floor(g);
  vec3 own = hash32(i + 3.7);
  float beat = uTime * rate * (0.7 + 0.6 * own.x) + own.y * 11.0, n = floor(beat), age = beat - n;
  vec3 luck = hash32(i + n * 5.31);
  if (luck.z > wet) return;
  float r = mix(0.08, 0.30, luck.x * luck.x) * smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.7, 1.0, age)) + 1e-4;
  vec2 d = vec2(g.x - i.x - 0.5 - (luck.y - 0.5) * 0.36, (g.y - i.y - 0.62 - 0.1 * luck.x) * tall);
  // Behind it, it gets narrow and ends in the water it has left on its way.
  if (d.y < 0.0) {
    float len = max(r, tail * tall * (0.25 + 0.75 * own.z) * r / 0.30);
    d.x *= 1.0 + 0.9 * min(1.0, -d.y / len);
    d.y *= r / len;
  }
  float e = length(d) / r * (1.0 + 0.08 * sin(atan(d.y, d.x) * 2.0 + luck.x * 20.0));
  float cover = 1.0 - smoothstep(0.62, 1.0, e);
  if (cover > look.z) look = vec3(back * d / r, cover);
}
vec3 lens() {
  vec3 look = vec3(0.0);
  vec2 q = (vUv - vec2(0.5, 0.44)) * vec2(uScreen.x / uScreen.y, 1.0);
  float wet = uBeads.x, still = 1.0 - uBeads.y;
  if (still > 0.01) {
    mat2 down = mat2(1.0, 0.0, 0.0, -1.0);
    vec2 p = vec2(q.x, -q.y) + 7.3;
    vec2 g = p / vec2(0.14, 0.22);
    drop(vec2(g.x, g.y - uBeads.w * (0.4 + 2.0 * hash12(vec2(floor(g.x), 7.0)))), 1.6, 0.32, 0.05, 0.34 * wet * still, down, look);
    drop(p.yx / 0.041, 1.0, 0.0, 0.07, 0.26 * wet * still, mat2(0.0, -1.0, 1.0, 0.0), look);
  }
  if (uBeads.y > 0.01) {
    float far = length(q), k = 34.0 / 6.2831853;
    vec2 out_ = q / max(far, 1e-3);
    mat2 back = mat2(-out_.y, out_.x, out_.x, out_.y);
    float seen = wet * uBeads.y * smoothstep(0.10, 0.42, far);
    vec2 g = vec2(atan(q.y, q.x), log(max(far, 1e-3))) * k + vec2(17.0, 0.0);
    drop(vec2(g.x, (g.y - uBeads.z * k * (0.6 + 0.8 * hash12(vec2(floor(g.x), 5.0)))) / 3.0), 3.0, 0.55, 0.35, 0.50 * seen, back, look);
    g *= 2.0;
    drop(vec2(g.x, (g.y - uBeads.z * 2.0 * k * (0.35 + 0.5 * hash12(vec2(floor(g.x), 9.0)))) / 3.0), 3.0, 0.4, 0.45, 0.40 * seen, back, look);
  }
  return look;
}
`;

/** Water on the glass of a camera that is out in the rain. */
export class Lens {
  readonly #state = new Vector4();
  readonly uniforms: Uniforms = { uBeads: { value: this.#state } };
  /** The camera has nothing over it that would keep the rain off. Whoever moves the camera says so. */
  bare = false;
  #was = false;

  /** Once for every picture: how hard it rains on it, 0 to 1, and how fast the air comes at it, m/s. */
  frame(dt: number, hard: number, speed: number): void {
    const s = this.#state;
    const drive = smoothstep(...DRIVES, speed);
    const wet = this.bare ? clamp01(1.3 * hard) : 0;
    if (!this.bare) s.x = 0;
    // It has been out there all the time, and only now one looks through it.
    else if (!this.#was) s.set(wet, drive, 0, 0);
    this.#was = this.bare;
    if (dt === 0) return;
    s.x = damp(s.x, wet, 1 / (wet > s.x ? WETS : DRIES[1] + (DRIES[0] - DRIES[1]) * drive), dt);
    if (s.x < 0.004) {
      s.set(0, drive, 0, 0);
      return;
    }
    s.y = damp(s.y, drive, 1.5, dt);
    s.z += dt * Math.min(1.1, speed / 40);
    s.w += dt * 0.012;
  }
}
