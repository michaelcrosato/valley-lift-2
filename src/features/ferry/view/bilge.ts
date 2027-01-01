import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from 'three';
import { clamp, damp, unrotate3, vec3, type Quat, type Vec3 } from '#kernel/index.ts';
import type { BodyData } from '#features/physics/api.ts';
import { ORDER } from '#view/order.ts';
import type { Stage } from '#view/stage.ts';
import { HULL } from '../hull.ts';

/**
 * Water in her. It lies level while her boards do not, so it is to be seen at the low end first, and when she is pulled
 * off or stops it goes on for a while: from end to end, and from side to side.
 */

/** From the middle to where her sides begin, and her ramps. Under the ramps her boards go up so much for each metre. */
const HALF = { x: HULL.wide / 2 - 0.05, z: HULL.end - 0.1 } as const;
const RISE = 0.26;
/** How many spots on her boards are looked at to find how high it stands, and how often. */
const [WIDE, LONG, TRIES] = [6, 14, 18];
/** It never stands steeper than that against her boards. */
const STEEP = 0.34;
/** How a shallow sheet of water goes to and fro: a wave runs as fast as it is deep, and dies away. */
const SLOSH = { least: 0.03, quick: 1.5, dies: 0.26 } as const;

const floorAt = (z: number): number => HULL.deck + Math.max(0, Math.abs(z) - HULL.flat) * RISE;

/** How high so many kilograms stand in the middle of her, while they stand `a` and `b` higher a metre to the right and astern. */
export const standsAt = (kg: number, a: number, b: number): number => {
  const spot = (4 * HALF.x * HALF.z) / (WIDE * LONG);
  const holds = (high: number): number => {
    let sum = 0;
    for (let i = 0; i < WIDE; i++)
      for (let k = 0; k < LONG; k++) {
        const x = (((i + 0.5) / WIDE) * 2 - 1) * HALF.x;
        const z = (((k + 0.5) / LONG) * 2 - 1) * HALF.z;
        sum += Math.max(0, high + a * x + b * z - floorAt(z));
      }
    return sum * spot * 1000;
  };
  let [low, high] = [-1.5, HULL.sides + 1.5];
  for (let i = 0; i < TRIES; i++) {
    const half = (low + high) / 2;
    if (holds(half) < kg) low = half;
    else high = half;
  }
  return (low + high) / 2;
};

const VERTEX = /* glsl */ `
in vec3 position;
uniform vec3 uStands; // how high it is in the middle, and how much higher a metre to the right and a metre astern
out vec3 vP;
out vec3 vQ;
out vec3 vN;
void main() {
  vQ = vec3(position.x, uStands.x + dot(position.xz, uStands.yz), position.z);
  vP = (modelMatrix * vec4(vQ, 1.0)).xyz;
  vN = mat3(modelMatrix) * normalize(vec3(-uStands.y, 1.0, -uStands.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uStir;
in vec3 vP;
in vec3 vQ;
in vec3 vN;
float swell(vec2 q) { vec4 n = textureLod(uNoise, q, 0.0); return n.g * 0.8 + n.b * 0.45; }
vec2 slopeAt(vec2 q) {
  vec2 e = vec2(1.0 / 256.0, 0.0);
  return vec2(swell(q + e) - swell(q - e), swell(q + e.yx) - swell(q - e.yx));
}
void main() {
  float depth = vQ.y - ${HULL.deck.toFixed(3)} - max(abs(vQ.z) - ${HULL.flat.toFixed(3)}, 0.0) * ${RISE.toFixed(3)};
  if (depth < 0.0005) discard;
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist;
  vec2 wave = slopeAt(vQ.xz / 1.9 + uTime * vec2(0.021, 0.034)) + slopeAt(vQ.zx / 0.83 - uTime * vec2(0.047, 0.029)) * 0.7;
  wave *= (0.25 + 2.4 * uStir) * smoothstep(40.0, 6.0, dist);
  vec2 rained = wetAt(vP.xz);
  if (dist < 20.0) wave += pelt(vP.xz, rained.y).xy * 0.7 * smoothstep(20.0, 9.0, dist);
  vec3 n = normalize(vN + vec3(wave.x, 0.0, wave.y));
  float nv = max(dot(n, v), 0.04), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(-v, n);
  vec4 cl = cloudsAt(r);
  float skyline = skylineAt(r.xz).x;
  vec3 sky = mix(roughSky(r, 0.15), skyAt(r) * (1.0 - cl.a) + cl.rgb, smoothstep(skyline - 0.02, skyline + 0.02, r.y));
  float sun = farLight(vP) * nearShadow(vP, n);
  vec3 light = uSunLight * sun * max(uSun.y, 0.0) + ambientAt(vec3(0.0, 1.0, 0.0)) + lampsOn(vP, n, 0.5);
  // Low down it mirrors her sides, which are wet wood.
  sky = mix(vec3(0.06, 0.045, 0.03) * light, sky, smoothstep(0.05, 0.3, r.y));
  vec3 h = normalize(v + uSun);
  float nh = sat(dot(n, h)), a2 = 0.0012, d = nh * nh * (a2 - 1.0) + 1.0;
  vec3 c = sky * F + min(uSunLight * sun * a2 / (d * d) * (0.02 + 0.98 * pow(1.0 - sat(dot(v, h)), 5.0)) * 0.25, vec3(26.0));
  // River and rain, and four years of what blows into a boat.
  float clear = exp(-depth / max(nv, 0.25) * 6.5);
  c += vec3(0.052, 0.056, 0.034) * light * (1.0 - clear) * (1.0 - F);
  float alpha = 1.0 - clear * (1.0 - F), edge = smoothstep(0.0005, 0.007, depth);
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, dist);
  o = vec4((c * air.a + air.rgb * alpha) * edge, alpha * edge);
}
`;

export class Bilge {
  readonly #mesh: Mesh;
  readonly #stands = { value: new Vector3() };
  readonly #stir = { value: 0 };
  /** How it leans to the right and astern, and how fast that changes. */
  readonly #lean = [0, 0];
  readonly #goes = [0, 0];
  readonly #before = vec3();
  #pulled: readonly [number, number] = [0, 0];

  constructor(stage: Stage) {
    const g = new BufferGeometry();
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [x * HALF.x, 0, z * HALF.z]));
    g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    const material = stage.material({
      name: 'bilge',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      side: 2,
      uniforms: { uStands: this.#stands, uStir: this.#stir },
    });
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    this.#mesh = new Mesh(g, material);
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = ORDER.bilge;
    this.#mesh.visible = false;
    stage.scene.add(this.#mesh);
  }

  hide(): void {
    this.#mesh.visible = false;
  }

  /** So many kilograms of it are in her, and she lies like that. `splash` is how much somebody stirs it, 0 to 1. */
  frame(dt: number, kg: number, b: Readonly<BodyData>, p: Vec3, q: Quat, splash: number): void {
    if (kg < 1) {
      this.hide();
      return;
    }
    const up = unrotate3(vec3(), q, vec3(0, 1, 0));
    const v = unrotate3(vec3(), q, b.v);
    if (!this.#mesh.visible) {
      this.#mesh.visible = true;
      this.#lean.splice(0, 2, -up.x / up.y, -up.z / up.y);
      this.#goes.splice(0, 2, 0, 0);
      Object.assign(this.#before, v);
      this.#pulled = [0, 0];
    }
    if (dt > 0) {
      // Whatever pulls at her leaves it behind.
      const pulls = (now: number, before: number, was: number): number =>
        damp(was, clamp((now - before) / dt, -3, 3), 5, dt);
      this.#pulled = [
        pulls(v.x, this.#before.x, this.#pulled[0]),
        pulls(v.z, this.#before.z, this.#pulled[1]),
      ];
      Object.assign(this.#before, v);
      const deep = Math.max(SLOSH.least, kg / (1000 * 4 * HALF.x * HALF.z));
      const runs = SLOSH.quick * Math.PI * Math.sqrt(9.81 * deep);
      const seconds = Math.min(dt, 0.05);
      for (const [i, size] of [2 * HALF.x, 2 * HALF.z].entries()) {
        const lies = -(i === 0 ? up.x : up.z) / up.y - this.#pulled[i]! / 9.81;
        const beat = runs / size;
        this.#goes[i]! +=
          (beat * beat * (lies - this.#lean[i]!) - 2 * SLOSH.dies * beat * this.#goes[i]!) * seconds;
        this.#lean[i] = clamp(this.#lean[i]! + this.#goes[i]! * seconds, -STEEP, STEEP);
      }
    }
    const [a, c] = [this.#lean[0]!, this.#lean[1]!];
    this.#stands.value.set(standsAt(kg, a, c), a, c);
    const busy = Math.min(1, splash + 3 * Math.hypot(this.#goes[0]!, this.#goes[1]!));
    this.#stir.value = damp(this.#stir.value, busy, 2.5, dt);
    this.#mesh.position.set(p.x, p.y, p.z);
    this.#mesh.quaternion.set(q.x, q.y, q.z, q.w);
  }
}
