import {
  BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  type RawShaderMaterial,
} from 'three';
import {
  clamp,
  clamp01,
  headingToQuat,
  lerp,
  mulQ,
  quat,
  smoothstep,
  vec3,
  wrapAngle,
  type Quat,
} from '#kernel/index.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { between } from '#features/physics/api.ts';
import { defineView } from '#view/feature.ts';
import { shapeRange } from '#view/solid.ts';
import type { Reach, Stage } from '#view/stage.ts';
import { cowOf, Herd, ORDER, STEP, Temper, type Who } from './api.ts';
import { strideAt, type Beast } from './herd.ts';
import { slinged } from './sling.ts';
import {
  BELL,
  BOWS,
  EYE,
  HIP,
  HOCK,
  HOOF,
  HORN,
  KNEE,
  NECK,
  NODS,
  POLL,
  RINGS,
  shape,
} from './view/shape.ts';

/** Metres to which a cow has ears and eyes, then only ears, and then she is gone. */
const CLOSE = 30;
const MIDDLE = 110;
const GONE = 900;
const MOST = ORDER.length + 1;
/** How far a cow sinks when she lies down, metres, and how high her folded legs are then. */
const SINKS = 0.6;
const FOLDED = 0.07;

const v2 = (a: readonly number[]): string => `vec2(${a.join(', ')})`;

/** Where a point of a cow is, once she has bent her neck, moved her legs or lain down on them. */
const POSE = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec4 aSkin;  // what it is, how far it goes with the neck and with the head, and how much sky it sees
in vec4 aLeg;   // how far it goes with a leg, where that one's hip is, when it steps, and how far it sways with the tail
in vec4 aSpot;  // where she stands, and her size
in vec4 aTurn;  // how she is turned
in vec4 aPose;  // strides taken, how far her legs swing, how far she has lain down, and how high her head is
in vec4 aLook;  // which of them she is, how far she looks to the side, whether she chews, and when she does what
const vec2 NECK = ${v2(NECK)}, POLL = ${v2(POLL)}, RINGS = ${v2(RINGS)}, KNEE = ${v2(KNEE)}, HOCK = ${v2(HOCK)};
vec2 turned(vec2 yz, float a) { float c = cos(a), s = sin(a); return vec2(c * yz.x - s * yz.y, s * yz.x + c * yz.y); }
vec3 turnedBy(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void pose(out vec3 at, out vec3 way) {
  float down = 1.0 - aPose.w, lies = aPose.z, own = aLook.w * 40.0;
  // Her bell stays upright, whatever her neck does. It swings with her steps, and when she tears at the grass.
  float bell = step(${(BELL - 0.5).toFixed(1)}, aSkin.x) * step(aSkin.x, ${(BELL + 0.5).toFixed(1)});
  vec3 hang = position - vec3(0.0, RINGS);
  float knocks = 0.1 * aPose.y * sin(aPose.x * 12.5663706) + 0.05 * smoothstep(0.8, 1.0, down) * sin(uTime * 2.9 + own);
  hang.xy = turned(hang.xy, knocks);
  at = mix(position, vec3(0.0, RINGS), bell);
  way = normal;
  // With her mouth in the grass she tears it off with a jerk of the head, and then she chews it from side to side.
  float tears = smoothstep(0.8, 1.0, down) * max(sin(uTime * 2.9 + own), 0.0);
  float chews = max(aLook.z, 0.5 * smoothstep(0.8, 1.0, down));
  at.x += chews * 0.009 * sin(uTime * 6.1 + own) * aSkin.z * smoothstep(1.2, 1.0, position.y);
  // Now and then an ear goes round, and then the other.
  float ear = step(0.07, abs(position.x)) * step(position.y, 1.36) * step(-1.09, position.z) * aSkin.z;
  at.y += ear * 0.05 * max(sin(uTime * 17.0), 0.0) * step(0.9, fract(uTime * 0.17 + aLook.w * 7.0 + 0.5 * step(0.0, position.x)));
  float nod = ${NODS.toFixed(2)} * down * aSkin.z, bow = -(${BOWS.toFixed(2)} * down - 0.05 * tears) * aSkin.y;
  at.yz = turned(at.yz - POLL, nod) + POLL;
  at.yz = turned(at.yz - NECK, bow) + NECK;
  way.yz = turned(way.yz, nod + bow);
  float yaw = aLook.y * (0.55 * aSkin.y + 0.45 * aSkin.z);
  at.xz = turned(at.xz - vec2(0.0, NECK.y), yaw) + vec2(0.0, NECK.y);
  way.xz = turned(way.xz, yaw);
  if (bell > 0.5) { at += hang; way = normal; }
  if (aLeg.x > 0.0) {
    // A leg on its way forward is lifted and bends: a foreleg at the knee, and a hind leg the other way at the hock.
    float back = step(0.0, aLeg.y), t = (aPose.x + aLeg.z) * 6.2831853, stands = 1.0 - lies;
    vec2 joint = mix(KNEE, HOCK, back);
    float below = smoothstep(joint.x + 0.04, joint.x - 0.04, position.y);
    float bend = mix(-1.5, 0.9, back) * max(cos(t), 0.0) * aPose.y * 1.6 * stands + (2.0 * back - 1.0) * 1.5 * lies;
    float swing = aPose.y * sin(t) * aLeg.x * stands;
    at.yz = turned(at.yz - joint, below * bend) + joint;
    vec2 hip = vec2(${HIP.toFixed(2)}, aLeg.y);
    at.yz = turned(at.yz - hip, -swing) + hip;
    way.yz = turned(way.yz, below * bend - swing);
    // Lying, she has them folded under her.
    float up = smoothstep(joint.x - 0.02, 0.95, position.y), sunk = ${SINKS.toFixed(1)} * lies;
    at.y = mix(
      mix(at.y, mix(${FOLDED.toFixed(2)}, position.y - ${SINKS.toFixed(1)}, up) + sunk, lies),
      at.y - joint.x + mix(joint.x, ${FOLDED.toFixed(2)}, lies) + sunk,
      step(0.5, below));
    at.x *= 1.0 + 0.35 * lies * (1.0 - up);
    at.z -= mix(0.10, 0.16, back) * lies * (1.0 - up);
  }
  // Her tail goes with her steps, and now and then it goes after a fly.
  float fly = smoothstep(0.55, 0.62, fract(uTime * 0.11 + aLook.w * 3.0)) * sin(uTime * 4.3 + own);
  at.x += aLeg.w * (0.24 * fly * (1.0 - lies) + 0.16 * aPose.y * sin(aPose.x * 6.2831853) + 0.25 * lies);
  at.y -= ${SINKS.toFixed(1)} * lies;
  if (aLeg.w * lies > 0.0) at.y = max(at.y, 0.03 + 0.1 * abs(at.x));
  at = turnedBy(aTurn, at * aSpot.w) + aSpot.xyz;
  way = turnedBy(aTurn, way);
}
`;

const VERTEX = /* glsl */ `
${POSE}
uniform vec4 uRange;
out vec3 vP;
out vec3 vN;
out vec3 vOwn;
out vec3 vSkin;
flat out vec2 vWho;
out float vFade;
void main() {
  float away = distance(aSpot.xyz, uEye);
  vFade = min(smoothstep(uRange.x, uRange.y, away), 1.0 - smoothstep(uRange.z, uRange.w, away));
  if (vFade <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  pose(vP, vN);
  vOwn = position;
  vSkin = aSkin.xzw;
  vWho = aLook.xw;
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

/**
 * Their coats. Duchess is a grey one of the mountains with a pale ring round her muzzle, Feather red with a white face,
 * Tuesday black and white, Skylark the colour of a fawn, and Pardon black with a brown back and a star on her brow.
 */
const COAT = /* glsl */ `
// Patches with round edges, from about -1 to 1. Both of her sides have their own.
float blots(vec3 p, float k) {
  float a = p.z * 5.1 + k * 2.1 + 0.9 * sin(p.y * 5.1 + k) + 0.7 * sin(p.x * 6.0);
  float b = p.y * 6.3 + p.x * 3.1 - p.z * 2.3 + k * 3.7 + 0.8 * sin(p.z * 4.1 + k * 1.3);
  float c = p.x * 5.3 + p.z * 3.9 - p.y * 1.7 + k * 5.1;
  return (sin(a) + sin(b) + 0.7 * sin(c)) / 2.7;
}
vec3 coat(vec3 p, float head, float who, float hair) {
  // From her poll down her face, metres, and across it.
  float along = (1.37 - p.y) * 0.69 - (1.055 + p.z) * 0.72 + 0.012 * hair, wide = abs(p.x);
  float face = smoothstep(0.95, 1.0, head), ruff = 1.0 - head;
  float tuft = smoothstep(0.52, 0.46, p.y) * smoothstep(0.82, 0.84, p.z) * smoothstep(0.1, 0.08, wide);
  float belly = smoothstep(0.76, 0.66, p.y + 0.03 * hair) * ruff, socks = smoothstep(0.5, 0.42, p.y + 0.05 * hair);
  float ring = 0.0;
  vec3 c, nose = vec3(0.030, 0.026, 0.025);
  if (who < 0.5) {
    c = mix(vec3(0.20, 0.145, 0.10), vec3(0.085, 0.06, 0.045), max(smoothstep(0.1, -0.75, p.z) * 0.8 * (1.0 - face), 0.7 * face));
    c = mix(c, vec3(0.34, 0.28, 0.21), 0.7 * belly + 0.5 * smoothstep(0.1, 0.02, wide) * smoothstep(1.2, 1.24, p.y) * smoothstep(-0.5, -0.3, p.z));
    c = mix(c, vec3(0.03, 0.025, 0.02), tuft);
    ring = 1.0;
  } else if (who < 1.5) {
    float white = max(max(smoothstep(0.05, 0.11, blots(p, 0.0) + 0.07 * hair), smoothstep(0.10, 0.13, along) * face), max(max(belly, socks), tuft));
    c = mix(vec3(0.27, 0.085, 0.03), vec3(0.62, 0.57, 0.48), white);
    nose = vec3(0.42, 0.22, 0.18);
  } else if (who < 2.5) {
    float blaze = face * smoothstep(0.045, 0.03, wide + 0.05 * (along - 0.2) * (along - 0.2) + 0.008 * hair) * smoothstep(0.02, 0.06, along);
    float white = max(max(smoothstep(0.02, 0.08, blots(p, 1.0) + 0.07 * hair) * ruff, blaze), max(max(belly, socks), tuft));
    c = mix(vec3(0.018, 0.016, 0.016), vec3(0.66, 0.64, 0.60), white);
  } else if (who < 3.5) {
    c = mix(vec3(0.40, 0.215, 0.09), vec3(0.20, 0.10, 0.045), max(0.65 * face, 0.5 * smoothstep(0.45, 0.36, p.y)));
    c = mix(c, vec3(0.55, 0.42, 0.28), 0.7 * belly);
    c = mix(c, vec3(0.05, 0.03, 0.02), tuft);
    ring = 1.0;
  } else {
    c = mix(vec3(0.022, 0.016, 0.013), vec3(0.12, 0.05, 0.022), 0.8 * smoothstep(1.14, 1.28, p.y + 0.03 * hair) * ruff);
    c = mix(c, vec3(0.60, 0.57, 0.52), face * smoothstep(0.05, 0.035, length(vec2(wide, (along - 0.17) * 0.6)) + 0.01 * hair));
  }
  c = mix(c, vec3(0.50, 0.44, 0.35), ring * face * smoothstep(0.36, 0.42, along));
  c = mix(c, nose, face * smoothstep(0.475, 0.5, along));
  return mix(c, vec3(0.006, 0.005, 0.005), face * smoothstep(0.022, 0.014, length(vec3(wide - 0.042, p.y - 1.028, p.z + 1.448))));
}
`;

const FRAGMENT = /* glsl */ `
in vec3 vP;
in vec3 vN;
in vec3 vOwn;
in vec3 vSkin;
flat in vec2 vWho;
in float vFade;
${COAT}
void main() {
  if (dither(gl_FragCoord.xy) > vFade) discard;
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(vN);
  float sun = farLight(vP) * nearShadow(vP, n), kind = floor(vSkin.x + 0.5);
  vec3 albedo;
  float rough = 0.55, gloss = 0.5, metal = 0.0;
  if (kind < -0.5) albedo = vec3(0.50, 0.29, 0.24);
  else if (kind < 0.5) {
    // Short hair, which lies along her and has a sheen. It is a little ragged where one colour meets another.
    float top = smoothstep(0.6, 0.85, abs(n.y));
    vec2 uv = mix(vOwn.zy, vOwn.zx, step(0.5, top)) + vWho.y * 5.0;
    float hair = 2.0 * texture(uNoise, uv * vec2(0.7, 1.9)).b - 1.0, soft = 2.0 * texture(uNoise, uv * 0.31).g - 1.0;
    albedo = coat(vOwn, vSkin.y, vWho.x, hair + 0.6 * soft);
    float close = smoothstep(22.0, 5.0, dist);
    albedo *= 1.0 + 0.16 * soft + 0.22 * hair * close;
    rough = 0.62 + 0.12 * hair * close;
    // What she walks through and lies down in stays on her.
    albedo = mix(albedo, vec3(0.16, 0.12, 0.075), 0.55 * smoothstep(0.34, 0.06, vOwn.y + 0.1 * soft) + 0.25 * smoothstep(0.1, 0.7, soft) * smoothstep(0.95, 0.6, vOwn.y) * step(0.3, vOwn.z));
    // Her nose is always wet.
    float nose = smoothstep(0.95, 1.0, vSkin.y) * smoothstep(1.06, 1.03, vOwn.y);
    rough = mix(rough, 0.25, nose);
    gloss = mix(gloss, 1.0, nose);
  } else if (kind < ${(HOOF + 0.5).toFixed(1)}) albedo = vec3(0.030, 0.026, 0.022);
  else if (kind < ${(HORN + 0.5).toFixed(1)}) {
    albedo = mix(vec3(0.42, 0.36, 0.24), vec3(0.05, 0.04, 0.035), smoothstep(1.43, 1.52, vOwn.y));
    rough = 0.35;
    gloss = 0.9;
  } else if (kind < ${(EYE + 0.5).toFixed(1)}) {
    albedo = vec3(0.008, 0.006, 0.005);
    rough = 0.08;
    gloss = 1.0;
  } else if (kind < ${(BELL + 0.5).toFixed(1)}) {
    albedo = vec3(0.62, 0.42, 0.17);
    rough = 0.34 + 0.2 * texture(uNoise, vOwn.xy * 1.7).b;
    metal = 0.9;
    gloss = 1.0;
  } else albedo = vec3(0.06, 0.03, 0.018);
  float rained = wetAt(vP.xz).x * smoothstep(-0.4, 0.4, n.y);
  albedo *= 1.0 - 0.3 * rained * (1.0 - metal);
  rough = mix(rough, 0.35, 0.6 * rained);
  o = finish(lit(Surface(albedo, rough, metal, n, vSkin.z, 0.0, gloss), vP, v, sun), dist);
}
`;

interface Seen {
  readonly who: Who;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: Readonly<Quat>;
  readonly pose: readonly [strides: number, swing: number, lies: number, head: number];
  readonly looks: number;
  readonly chews: boolean;
}

/** All the cows that are drawn in one shape. */
class Shown {
  readonly #g = new InstancedBufferGeometry();
  readonly #rows = ['aSpot', 'aTurn', 'aPose', 'aLook'].map((name) => {
    const to = new Float32Array(MOST * 4);
    return { name, to, attribute: new InstancedBufferAttribute(to, 4) };
  });
  readonly #mesh: Mesh;
  readonly #from: number;
  readonly #to: number;
  #n = 0;

  constructor(stage: Stage, fine: 0 | 1 | 2, from: number, to: number, reach: Reach) {
    const { position, normal, skin, leg, index } = shape(fine);
    const g = this.#g;
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    g.setAttribute('aSkin', new BufferAttribute(skin, 4));
    g.setAttribute('aLeg', new BufferAttribute(leg, 4));
    g.setIndex(new BufferAttribute(index, 1));
    for (const { name, attribute } of this.#rows) g.setAttribute(name, attribute);
    g.instanceCount = 0;
    const range = shapeRange(from, to, fine === 0 ? 0.8 : 0.93);
    this.#from = range.x;
    this.#to = range.w;
    const uniforms = { uRange: { value: range } };
    const material = stage.material({ name: 'cows', vertex: VERTEX, fragment: FRAGMENT, uniforms });
    const shadow: RawShaderMaterial = stage.shadowMaterial({
      name: 'cows',
      vertex: SHADOW_VERTEX,
      uniforms,
    });
    this.#mesh = new Mesh(g, material);
    this.#mesh.frustumCulled = false;
    this.#mesh.visible = false;
    stage.scene.add(this.#mesh);
    stage.cast(new Mesh(g, shadow), this.#mesh, reach).frustumCulled = false;
  }

  clear(): void {
    this.#n = 0;
  }

  add({ who, x, y, z, turn, pose, looks, chews }: Seen, away: number): void {
    if (this.#n === MOST || away < this.#from || away >= this.#to) return;
    const i = ORDER.indexOf(who);
    const rows = [
      [x, y, z, cowOf(who).size],
      [turn.x, turn.y, turn.z, turn.w],
      pose,
      [i, looks, chews ? 1 : 0, (i + 0.5) / ORDER.length],
    ];
    for (const [k, { to }] of this.#rows.entries()) to.set(rows[k]!, this.#n * 4);
    this.#n++;
  }

  /** Hands the list to the graphics card. */
  show(): void {
    this.#mesh.visible = this.#n > 0;
    this.#g.instanceCount = this.#n;
    if (this.#n > 0) for (const { attribute } of this.#rows) attribute.needsUpdate = true;
  }
}

/** How steep it is there along this way, radians: over so many metres to either side. */
const slopeAt = (g: GroundService, x: number, z: number, heading: number, reach: number): number => {
  const [dx, dz] = [Math.sin(heading) * reach, -Math.cos(heading) * reach];
  return clamp(Math.atan2(g.top(x + dx, z + dz) - g.top(x - dx, z - dz), 2 * reach), -0.5, 0.5);
};

/** One who goes where she likes, `t` of the way from her last step to this one. */
const grazing = (who: Who, b: Beast, t: number, ground: GroundService): Seen => {
  const { was } = b;
  const [x, z] = [lerp(was.x, b.x, t), lerp(was.z, b.z, t)];
  const heading = was.heading + wrapAngle(b.heading - was.heading) * t;
  const lies = smoothstep(0, 1, lerp(was.lies, b.lies, t));
  const went = Math.hypot(b.x - was.x, b.z - was.z);
  const speed = went / STEP;
  const stride = strideAt(speed);
  // Standing she keeps herself upright across the slope, and lying she lies on it.
  const pitch = slopeAt(ground, x, z, heading, 0.55) / 2;
  const roll = (lies * slopeAt(ground, x, z, heading + Math.PI / 2, 0.4)) / 2;
  const tilt = mulQ(quat(Math.sin(pitch), 0, 0, Math.cos(pitch)), quat(0, 0, Math.sin(roll), Math.cos(roll)));
  return {
    ...{ who, x, y: ground.top(x, z), z, turn: mulQ(headingToQuat(heading), tilt) },
    pose: [
      (b.way - (went / stride) * (1 - t)) % 64,
      Math.min(0.42, 0.36 * stride) * smoothstep(0.02, 0.2, speed),
      lies,
      lerp(was.head, b.head, t),
    ],
    looks: lerp(was.looks, b.looks, t),
    chews: b.does === 'chews' || b.does === 'rests',
  };
};

const p = vec3();
const q = quat();

export default defineView({
  id: 'cows',
  create({ stage }) {
    const shown = [
      new Shown(stage, 2, 0, CLOSE, { near: true, mid: true }),
      new Shown(stage, 1, CLOSE, MIDDLE, { near: true, mid: true }),
      new Shown(stage, 0, MIDDLE, GONE, { mid: true, far: true }),
    ];
    const eye = stage.camera.position;
    const add = (s: Seen): void => {
      const away = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z);
      for (const h of shown) h.add(s, away);
    };
    return {
      frame({ alpha, world }) {
        for (const h of shown) h.clear();
        const ground = world.use(Ground);
        const herd = world.use(Herd);
        const t = clamp01((world.time - herd.at + alpha / 120) / STEP);
        for (const [who, b] of herd.all) {
          if (Math.hypot(b.x - eye.x, b.z - eye.z) < GONE) add(grazing(who, b, t, ground));
        }
        const held = slinged(world);
        if (held) {
          const { who, entity, slung, body } = held;
          between(body, alpha, p, q);
          const { kicks, mood } = world.get(entity, Temper) ?? { kicks: 0, mood: 'calm' };
          const now = world.time + alpha / 120;
          // In the air her legs hang, and that they do nothing is no fault of hers.
          const strides = now * (kicks > 0 ? 1.9 : slung.up ? 0.21 : 0);
          const swing = kicks > 0 ? 0.85 : slung.up ? 0.11 : 0;
          const calm = mood === 'calm';
          add({
            ...{ who, x: p.x, y: p.y, z: p.z, turn: q },
            pose: [strides % 64, swing, 0, calm ? 0.86 + 0.06 * Math.sin(now * 0.4) : 1],
            looks: calm ? 0.5 * Math.sin(now * 0.23) : 0.8 * Math.sin(now * 1.7),
            chews: calm,
          });
        }
        for (const h of shown) h.show();
      },
    };
  },
});
