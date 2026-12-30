import {
  BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  type RawShaderMaterial,
} from 'three';
import { clamp, clamp01, hash2, lerp, smoothstep } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { shapeRange } from '#view/solid.ts';
import type { Reach, Stage } from '#view/stage.ts';
import { Flocks, STEP } from './api.ts';
import { strideAt } from './flock.ts';
import { BOWS, FACE, HIP, HOOF, NECK, NODS, POLL, shape } from './view/shape.ts';

/** Metres to which they have all their wool, then less of it, and then they are gone. */
const CLOSE = 32;
const MIDDLE = 110;
const GONE = 700;
const MOST = 400;

/** Where a point of a sheep is, once it has bent its neck and moved its legs. */
const POSE = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec4 aSkin;  // what it is, how far it goes with the neck and with the head, and how much sky it sees
in vec4 aLeg;   // how far it goes with a leg, where that one's hip is, and when it steps: walking and running
in vec4 aSpot;  // where it stands, and which way it looks
in vec4 aPose;  // strides taken, how far its legs swing, how much it runs, and how high its head is
in vec4 aLook;  // its luck, its size, the slope it stands on, and what the farmer painted on it
const vec2 NECK = vec2(${NECK.join(', ')}), POLL = vec2(${POLL.join(', ')});
vec2 turned(vec2 yz, float a) { float c = cos(a), s = sin(a); return vec2(c * yz.x - s * yz.y, s * yz.x + c * yz.y); }
void pose(out vec3 at, out vec3 way) {
  at = position;
  way = normal;
  float down = 1.0 - aPose.w;
  // Its mouth is never still while it eats, and now and then an ear twitches.
  float eats = smoothstep(0.75, 1.0, down) * sin(uTime * (3.1 + aLook.x) + aLook.x * 40.0);
  float ear = step(0.075, abs(position.x)) * aSkin.z;
  at.y += ear * 0.03 * max(sin(uTime * 23.0), 0.0) * step(0.93, fract(uTime * 0.21 + aLook.x * 17.0));
  float nod = ${NODS.toFixed(2)} * down + 0.07 * eats, bow = -(${BOWS.toFixed(2)} * down + 0.035 * eats);
  at.yz = turned(at.yz - POLL, nod * aSkin.z) + POLL;
  way.yz = turned(way.yz, nod * aSkin.z);
  at.yz = turned(at.yz - NECK, bow * aSkin.y) + NECK;
  way.yz = turned(way.yz, bow * aSkin.y);
  float t = (aPose.x + mix(aLeg.z, aLeg.w, aPose.z)) * 6.2831853, swing = aPose.y * sin(t) * aLeg.x;
  // A leg on its way forward is lifted, and bends at the hock.
  float bend = 1.5 * max(cos(t), 0.0) * aPose.y * aLeg.x * smoothstep(0.3, 0.16, position.y);
  vec2 hock = vec2(0.23, aLeg.y + (aLeg.y > 0.0 ? 0.06 : 0.0)), hip = vec2(${HIP.toFixed(2)}, aLeg.y);
  at.yz = turned(at.yz - hock, bend) + hock;
  at.yz = turned(at.yz - hip, -swing) + hip;
  way.yz = turned(way.yz, bend - swing);
  // Running, it rocks: up on its hind legs, down on its forelegs.
  float rock = aPose.z * aPose.y * 0.13 * cos(aPose.x * 6.2831853 + 0.9);
  at.yz = turned(at.yz, rock + aLook.z);
  at.y += aPose.z * aPose.y * 0.07 * (0.5 + 0.5 * sin(aPose.x * 6.2831853 * 2.0));
  way.yz = turned(way.yz, rock + aLook.z);
  at *= aLook.y;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  at = vec3(c * at.x - s * at.z, at.y, s * at.x + c * at.z) + aSpot.xyz;
  way = vec3(c * way.x - s * way.z, way.y, s * way.x + c * way.z);
}
`;

const VERTEX = /* glsl */ `
${POSE}
uniform vec4 uRange;
out vec3 vP;
out vec3 vN;
out vec3 vOwn;
flat out vec4 vLook;
out vec2 vSkin;
out float vFade;
void main() {
  float away = distance(aSpot.xyz, uEye);
  vFade = min(smoothstep(uRange.x, uRange.y, away), 1.0 - smoothstep(uRange.z, uRange.w, away));
  if (vFade <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  pose(vP, vN);
  vOwn = position;
  vLook = aLook;
  vSkin = aSkin.xw;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

const SHADOW_VERTEX = /* glsl */ `
${POSE}
uniform vec4 uRange;
void main() {
  float away = distance(aSpot.xyz, uEye);
  if (away < uRange.y || away >= uRange.z) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  vec3 at, way;
  pose(at, way);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec3 vP;
in vec3 vN;
in vec3 vOwn;
flat in vec4 vLook;
in vec2 vSkin;
in float vFade;
void main() {
  if (dither(gl_FragCoord.xy) > vFade) discard;
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(vN);
  float sun = farLight(vP) * nearShadow(vP, n);
  float luck = vLook.x, dark = step(0.955, fract(luck * 7.3)), wool = 1.0 - step(0.5, vSkin.x);
  vec3 albedo;
  float rough = 0.95, gloss = 0.25;
  if (wool > 0.5) {
    // Locks as thick as a finger, seen from the side and from above. Further off they are only a softer light.
    float top = smoothstep(0.6, 0.85, abs(n.y));
    vec2 side = vOwn.zy + luck * 7.0, above = vOwn.zx + luck * 5.0;
    float lock = mix(texture(uNoise, side * 0.85).b, texture(uNoise, above * 0.85).b, top);
    float patch_ = mix(texture(uNoise, side * 0.42).g, texture(uNoise, above * 0.42).g, top);
    float close = smoothstep(26.0, 7.0, dist);
    vec2 slope = vec2(dFdx(lock), dFdy(lock)) * close;
    vec3 px = dFdx(vP), py = dFdy(vP), a = cross(py, n), b = cross(n, px);
    float size = dot(px, a);
    n = normalize(abs(size) * n - 0.016 * sign(size) * (slope.x * a + slope.y * b));
    albedo = mix(vec3(0.60, 0.53, 0.41), vec3(0.50, 0.43, 0.31), patch_) * mix(1.0, 0.72 + 0.5 * lock, close);
    // It lies down in the mud, and it walks through it.
    albedo = mix(albedo, vec3(0.20, 0.155, 0.10), 0.6 * smoothstep(0.50, 0.33, vOwn.y + 0.09 * patch_) + 0.12 * fract(luck * 31.0));
    albedo = mix(albedo, vec3(0.055, 0.042, 0.032), dark);
    // The mark by which a farmer knows his own.
    float daub = smoothstep(0.115, 0.085, distance(vOwn.zy, vec2(0.27, 0.77)) + 0.05 * (lock - 0.5));
    if (vLook.w > 0.5) albedo = mix(albedo, vLook.w < 1.5 ? vec3(0.34, 0.045, 0.03) : vLook.w < 2.5 ? vec3(0.035, 0.09, 0.28) : vec3(0.05, 0.17, 0.07), 0.85 * daub * (1.0 - dark));
  } else if (vSkin.x < ${(FACE + 0.5).toFixed(1)}) {
    albedo = mix(vec3(0.045, 0.038, 0.034), vec3(0.40, 0.34, 0.26), step(3.5, vLook.w) * (1.0 - dark));
    rough = 0.7;
    gloss = 0.7;
  } else if (vSkin.x < ${(HOOF + 0.5).toFixed(1)}) albedo = vec3(0.035, 0.03, 0.026);
  else {
    albedo = vec3(0.012);
    rough = 0.12;
    gloss = 1.0;
  }
  float rained = wetAt(vP.xz).x * smoothstep(-0.4, 0.4, n.y);
  albedo *= 1.0 - 0.36 * rained;
  rough = mix(rough, 0.6, 0.6 * rained);
  vec3 c = lit(Surface(albedo, rough, 0.0, n, vSkin.y, 0.0, gloss), vP, v, sun);
  // The ends of the wool catch the light, so against the sun a sheep has a bright edge.
  if (wool > 0.5) {
    float edge = pow(1.0 - max(dot(n, v), 0.0), 3.0), against = pow(max(dot(-v, uSun), 0.0), 2.0);
    c += albedo * edge * (uSunLight * sun * (0.22 + 1.3 * against) * smoothstep(-0.6, 0.3, dot(n, uSun)) + 0.35 * ambientAt(n)) * vSkin.y * (1.0 - 0.6 * rained);
  }
  o = finish(c, dist);
}
`;

/** All the sheep that are drawn in one shape. */
class Herd {
  readonly #g = new InstancedBufferGeometry();
  readonly #spot = new Float32Array(MOST * 4);
  readonly #pose = new Float32Array(MOST * 4);
  readonly #look = new Float32Array(MOST * 4);
  readonly #lists: readonly InstancedBufferAttribute[];
  readonly mesh: Mesh;
  readonly from: number;
  readonly to: number;
  #n = 0;

  constructor(stage: Stage, fine: 0 | 1 | 2, from: number, to: number, reach: Reach) {
    const { position, normal, skin, leg, index } = shape(fine);
    const g = this.#g;
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    g.setAttribute('aSkin', new BufferAttribute(skin, 4));
    g.setAttribute('aLeg', new BufferAttribute(leg, 4));
    g.setIndex(new BufferAttribute(index, 1));
    this.#lists = [this.#spot, this.#pose, this.#look].map((l) => new InstancedBufferAttribute(l, 4));
    for (const [i, name] of ['aSpot', 'aPose', 'aLook'].entries()) g.setAttribute(name, this.#lists[i]!);
    g.instanceCount = 0;
    const range = shapeRange(from, to, fine === 0 ? 0.8 : 0.93);
    this.from = range.x;
    this.to = range.w;
    const uniforms = { uRange: { value: range } };
    const material = stage.material({ name: 'sheep', vertex: VERTEX, fragment: FRAGMENT, uniforms });
    const shadow: RawShaderMaterial = stage.shadowMaterial({
      name: 'sheep',
      vertex: SHADOW_VERTEX,
      uniforms,
    });
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    stage.scene.add(this.mesh);
    stage.cast(new Mesh(g, shadow), this.mesh, reach).frustumCulled = false;
  }

  clear(): void {
    this.#n = 0;
  }

  add(spot: readonly number[], pose: readonly number[], look: readonly number[]): void {
    if (this.#n === MOST) return;
    const o = this.#n++ * 4;
    this.#spot.set(spot, o);
    this.#pose.set(pose, o);
    this.#look.set(look, o);
  }

  /** Hands the list to the graphics card. */
  show(): void {
    this.mesh.visible = this.#n > 0;
    this.#g.instanceCount = this.#n;
    if (this.#n > 0)
      for (const l of this.#lists) {
        l.clearUpdateRanges();
        l.addUpdateRange(0, this.#n * 4);
        l.needsUpdate = true;
      }
  }
}

/** What a farmer painted on his sheep: 0 is nothing, then red, blue and green. On a farm with 4 they also have pale faces. */
const markOf = (flock: number): number => Math.floor(hash2(flock, 3, 671) * 5);

export default defineView({
  id: 'sheep',
  create({ stage }) {
    const herds = [
      new Herd(stage, 2, 0, CLOSE, { near: true, mid: true }),
      new Herd(stage, 1, CLOSE, MIDDLE, { near: true, mid: true }),
      new Herd(stage, 0, MIDDLE, GONE, { mid: true, far: true }),
    ];
    return {
      frame({ alpha, world }) {
        const flocks = world.use(Flocks);
        const ground = world.use(Ground);
        const eye = stage.camera.position;
        // They take a step every tenth of a second, and are seen on their way from one to the next.
        const t = clamp01((world.time - flocks.at + alpha / 120) / STEP);
        for (const h of herds) h.clear();
        for (const { fold, sheep } of flocks.near.values()) {
          const mark = markOf(fold.id);
          for (const s of sheep) {
            const x = lerp(s.px, s.x, t);
            const z = lerp(s.pz, s.z, t);
            const y = ground.top(x, z);
            const away = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
            if (away > GONE) continue;
            const turn = s.heading - s.was;
            const heading = s.was + (turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI) * t;
            const [hx, hz] = [Math.sin(heading) * 0.3, -Math.cos(heading) * 0.3];
            const slope =
              away < MIDDLE ? Math.atan2(ground.top(x + hx, z + hz) - ground.top(x - hx, z - hz), 0.6) : 0;
            const went = Math.hypot(s.x - s.px, s.z - s.pz);
            const speed = went / STEP;
            const size = lerp(0.88, 1.08, s.luck);
            const stride = strideAt(speed);
            const spot = [x, y, z, heading];
            const pose = [
              (s.way - (went / stride) * (1 - t)) % 64,
              Math.min(0.75, stride * 0.5) * smoothstep(0.02, 0.25, speed),
              smoothstep(2, 3.6, speed),
              s.head,
            ];
            const look = [s.luck, size, clamp(slope, -0.5, 0.5), mark];
            for (const h of herds) if (away >= h.from && away < h.to) h.add(spot, pose, look);
          }
        }
        for (const h of herds) h.show();
      },
    };
  },
});
