import { clamp, damp, lerp, smoothstep, TAU, type Vec3 } from '#kernel/index.ts';
import {
  BONES,
  CHEST,
  EARS,
  FORE,
  HEAD,
  HIND,
  JAW,
  JOINTS,
  LEGS,
  NECK,
  PELVIS,
  TAIL,
  type Body,
} from './body.ts';
import { strideOf } from '../gait.ts';
import type { Holds } from '../api.ts';

/** Where a paw stands in the dog's own axes, and how far its foot is folded: 0 upright, 1.25 flat on the ground. */
type Paw = readonly [x: number, y: number, z: number, folds: number];
/**
 * How a dog holds itself. Where its hips are, then turns of one bone against the one before it, radians: up, and to its
 * right.
 */
export interface Pose {
  readonly high: number;
  readonly back: number;
  readonly pitch: number;
  readonly roll: number;
  readonly spine: number;
  readonly spineYaw: number;
  readonly neck: number;
  readonly neckYaw: number;
  readonly head: number;
  readonly headYaw: number;
  readonly headRoll: number;
  readonly jaw: number;
  /** How far its ears lie back. */
  readonly ears: number;
  readonly tail: number;
  readonly tailYaw: number;
  /** How much further each part of its tail turns than the one before. */
  readonly tailCurl: number;
  readonly paws: readonly [Paw, Paw, Paw, Paw];
}

const both = (fore: Paw, hind: Paw): Pose['paws'] => [
  [-fore[0], fore[1], fore[2], fore[3]],
  fore,
  [-hind[0], hind[1], hind[2], hind[3]],
  hind,
];
const STANDS: Pose = {
  ...{ high: 0.47, back: 0.24, pitch: 0, roll: 0, spine: 0, spineYaw: 0 },
  ...{ neck: 0, neckYaw: 0, head: 0, headYaw: 0, headRoll: 0, jaw: 0, ears: 0 },
  ...{ tail: 0.1, tailYaw: 0, tailCurl: 0 },
  paws: both([0.08, 0, -0.235, 0], [0.08, 0, 0.29, 0]),
};
const SITS: Pose = {
  ...STANDS,
  ...{ high: 0.135, back: 0.16, pitch: 0.8, spine: 0.02, neck: -0.12, head: -0.66 },
  ...{ tail: 1.75, tailCurl: 0.06 },
  paws: both([0.075, 0, -0.225, 0], [0.125, 0.005, -0.03, 1.28]),
};
const LIES: Pose = {
  ...STANDS,
  ...{ high: 0.155, back: 0.24, pitch: 0.03, neck: 0.06, head: -0.06, tail: 1.05, tailCurl: 0.03 },
  paws: both([0.075, 0.006, -0.55, 1.2], [0.15, 0.005, 0.12, 1.28]),
};
const POSES = {
  stands: STANDS,
  sits: SITS,
  lies: LIES,
  /** Its chin on its paws. */
  dozes: { ...LIES, neck: -0.78, head: 0.62, ears: 0.3 },
  /** Nose to tail. */
  curls: {
    ...LIES,
    ...{ high: 0.14, roll: 0.2, spine: -0.03, spineYaw: 0.8, neck: -0.6, neckYaw: 0.85 },
    ...{ head: 0.35, headYaw: 0.45, ears: 0.3, tail: 1.05, tailYaw: -0.75, tailCurl: -0.35 },
    paws: [
      [0.2, 0.006, -0.2, 1.2],
      [0.27, 0.006, -0.12, 1.2],
      [0.02, 0.005, 0.02, 1.28],
      [0.2, 0.005, 0.14, 1.28],
    ],
  },
  sniffs: { ...STANDS, pitch: -0.05, neck: -1.2, head: 0.42, tail: 0.35 },
  /** It says so with all of itself. */
  barks: { ...STANDS, pitch: 0.03, neck: 0.16, head: 0.08, ears: 0.5, tail: 0.7 },
  shakes: { ...STANDS, neck: -0.35, head: 0.1, ears: 0.6, tail: 0.3 },
  /** With a hind foot, somewhere behind the ear. */
  scratches: {
    ...SITS,
    ...{ roll: -0.12, neck: -0.2, neckYaw: 0.35, head: -0.55, headRoll: 0.35, ears: 0.4 },
    paws: [SITS.paws[0], SITS.paws[1], SITS.paws[2], [0.15, 0.36, -0.13, 0.5]],
  },
} satisfies Record<Holds, Pose>;

/** What it is doing right now, for whoever draws it. */
export interface Manner {
  readonly holds: Holds;
  /** m/s, and strides taken so far. */
  readonly speed: number;
  readonly way: number;
  /** Radians to its right and up to what it looks at. */
  readonly yaw: number;
  readonly up: number;
  /** 0 to 1: how much its tail wags, how hard it breathes, and how wide its mouth is open. */
  readonly wags: number;
  readonly pants: number;
  readonly barks: number;
}

/** When each paw is put down, walking, trotting and running. */
const WALKS = [0.25, 0.75, 0, 0.5] as const;
const TROTS = [0.5, 1, 0, 0.5] as const;
const RUNS = [0.46, 0.56, 0, 0.1] as const;

const paw = (rest: Paw, phase: number, long: number, stands: number, lift: number): Paw => {
  const t = ((phase % 1) + 1) % 1;
  const [x, , z, folds] = rest;
  if (t < stands) return [x * 0.85, 0, z + long * (t / stands - 0.5), folds];
  const s = (t - stands) / (1 - stands);
  const go = s * s * (3 - 2 * s);
  return [x * 0.85, lift * Math.sin(Math.PI * s), z + long * (0.5 - go), folds - 1.1 * Math.sin(Math.PI * s)];
};

/** A dog on its way. */
const goes = (base: Pose, speed: number, way: number): Pose => {
  const trot = smoothstep(1.3, 1.9, speed);
  const run = smoothstep(3.2, 4.4, speed);
  const stands = lerp(lerp(0.6, 0.44, trot), 0.24, run);
  const long = Math.min(0.5, strideOf(speed) * stands);
  const lift = lerp(lerp(0.05, 0.075, trot), 0.12, run) * smoothstep(0, 0.5, speed);
  const [a, b] = [way * TAU, way * TAU * 2];
  return {
    ...base,
    high: base.high - 0.012 * trot - 0.03 * run + lerp(0.006, 0.014, trot) * Math.cos(b) * (1 - run),
    pitch: base.pitch + 0.13 * run * Math.sin(a + 0.6),
    // Its back opens and closes as it runs.
    spine: base.spine - 0.2 * run * Math.sin(a - 0.4),
    spineYaw: base.spineYaw + 0.05 * (1 - run) * Math.sin(a),
    neck: base.neck - 0.28 * run - 0.06 * trot - 0.09 * run * Math.sin(a + 0.3),
    head: base.head + 0.24 * run + 0.05 * trot,
    ears: Math.max(base.ears, 0.7 * run),
    tail: base.tail + 0.45 * trot + 0.25 * run,
    paws: [0, 1, 2, 3].map((i) => {
      const when = lerp(lerp(WALKS[i]!, TROTS[i]!, trot), RUNS[i]!, run);
      return paw(base.paws[i]!, way - when, long, stands, lift);
    }) as unknown as Pose['paws'],
  };
};

const mix = (a: Pose, b: Pose, k: (now: number, to: number) => number): Pose => {
  const out: Record<string, unknown> = {};
  for (const [name, to] of Object.entries(b) as [keyof Pose, Pose[keyof Pose]][])
    out[name] =
      typeof to === 'number'
        ? k(a[name] as number, to)
        : to.map((p, i) => p.map((n, j) => k(a.paws[i]![j]!, n)));
  return out as unknown as Pose;
};

/** Its bones: which way each is turned, three rows of three, and where its joint is. */
export interface Bones {
  readonly turn: Float32Array;
  readonly at: Float32Array;
}
export const newBones = (): Bones => ({
  turn: new Float32Array(BONES * 9),
  at: new Float32Array(BONES * 3),
});

type Turn = readonly number[];
const times = (a: Turn, b: Turn): Turn => {
  const out: number[] = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[c + 3]! + a[r * 3 + 2]! * b[c + 6]!);
  return out;
};
const on = (m: Turn, { x, y, z }: Vec3): Vec3 => ({
  x: m[0]! * x + m[1]! * y + m[2]! * z,
  y: m[3]! * x + m[4]! * y + m[5]! * z,
  z: m[6]! * x + m[7]! * y + m[8]! * z,
});
const plus = (a: Vec3, b: Vec3, k = 1): Vec3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const minus = (a: Vec3, b: Vec3): Vec3 => plus(a, b, -1);
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const unit = (a: Vec3): Vec3 => {
  const l = Math.sqrt(dot(a, a)) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
/** To its right, then up, then over on its right side. */
const turned = (yaw: number, up: number, roll: number): Turn => {
  const [cy, sy, cx, sx, cz, sz] = [yaw, up, -roll].flatMap((a) => [Math.cos(a), Math.sin(a)]) as [
    ...[number, number, number],
    ...[number, number, number],
  ];
  return times(times([cy, 0, -sy, 0, 1, 0, sy, 0, cy], [1, 0, 0, 0, cx, -sx, 0, sx, cx]), [
    ...[cz, -sz, 0, sz, cz, 0],
    ...[0, 0, 1],
  ]);
};
/** Turns that take one stretch of a leg, and the way it bends, to another. */
const between = (from: Vec3, bends: Vec3, to: Vec3, bent: Vec3): Turn => {
  const frame = (a: Vec3, b: Vec3): readonly [Vec3, Vec3, Vec3] => {
    const u = unit(a);
    const w = unit(cross(u, b));
    return [u, cross(w, u), w];
  };
  const [f, t] = [frame(from, bends), frame(to, bent)];
  const out: number[] = [];
  for (const r of ['x', 'y', 'z'] as const)
    for (const c of ['x', 'y', 'z'] as const)
      out.push(t[0][r] * f[0][c] + t[1][r] * f[1][c] + t[2][r] * f[2][c]);
  return out;
};

/** Works out where all bones of a dog are that holds itself like this. */
export const bend = (p: Pose, out: Bones): void => {
  const put = (bone: number, turn: Turn, at: Vec3): void => {
    out.turn.set(turn, bone * 9);
    out.at.set([at.x, at.y, at.z], bone * 3);
  };
  /** A bone that hangs on another. */
  const hang = (
    bone: number,
    joint: Vec3,
    parent: { turn: Turn; at: Vec3; joint: Vec3 },
    turn: Turn,
  ): { turn: Turn; at: Vec3; joint: Vec3 } => {
    const own = {
      turn: times(parent.turn, turn),
      at: plus(parent.at, on(parent.turn, minus(joint, parent.joint))),
      joint,
    };
    put(bone, own.turn, own.at);
    return own;
  };
  const pelvis = {
    turn: turned(0, p.pitch, p.roll),
    at: { x: 0, y: p.high, z: p.back },
    joint: JOINTS.pelvis,
  };
  put(PELVIS, pelvis.turn, pelvis.at);
  const chest = hang(CHEST, JOINTS.chest, pelvis, turned(p.spineYaw, p.spine, 0));
  const neck = hang(NECK, JOINTS.neck, chest, turned(p.neckYaw, p.neck, 0));
  const head = hang(HEAD, JOINTS.head, neck, turned(p.headYaw, p.head, p.headRoll));
  hang(JAW, JOINTS.jaw, head, turned(0, -p.jaw, 0));
  for (const [i, bone] of EARS.entries()) {
    const s = i === 0 ? -1 : 1;
    hang(bone, { ...JOINTS.ear, x: JOINTS.ear.x * s }, head, turned(0, p.ears * 0.9, s * p.ears * 0.35));
  }
  let tail = pelvis;
  for (const [i, bone] of TAIL.entries())
    tail = hang(
      bone,
      JOINTS.tail[i]!,
      tail,
      i === 0 ? turned(p.tailYaw, -p.tail, 0) : turned(p.tailYaw * 0.6 + p.tailCurl, -0.14 * p.tail, 0),
    );

  for (const [i, bone] of LEGS.entries()) {
    const s = i % 2 === 0 ? -1 : 1;
    const hind = i > 1;
    const [hip, knee, hock, sole] = (hind ? HIND : FORE).map((j) => ({ ...j, x: j.x * s })) as [
      ...[Vec3, Vec3],
      ...[Vec3, Vec3],
    ];
    const from = hind ? pelvis : chest;
    const top = plus(from.at, on(from.turn, minus(hip, from.joint)));
    const [x, y, z, folds] = p.paws[i]!;
    const foot = turned(0, folds, 0);
    const want = minus({ x, y, z }, on(foot, minus(sole, hock)));
    // Two sticks and a hinge. An elbow points back, and a knee ahead.
    const [l1, l2] = [
      Math.sqrt(dot(minus(knee, hip), minus(knee, hip))),
      Math.sqrt(dot(minus(hock, knee), minus(hock, knee))),
    ];
    const line = minus(want, top);
    const far = clamp(Math.sqrt(dot(line, line)), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998);
    const dir = unit(line);
    const ankle = plus(top, dir, far);
    const points = { x: 0, y: 0, z: hind ? -1 : 1 };
    const bends = on(from.turn, points);
    const a = (l1 * l1 - l2 * l2 + far * far) / (2 * far);
    const aside = unit(
      minus(bends, { x: dir.x * dot(bends, dir), y: dir.y * dot(bends, dir), z: dir.z * dot(bends, dir) }),
    );
    const mid = plus(plus(top, dir, a), aside, Math.sqrt(Math.max(0, l1 * l1 - a * a)));
    put(bone, between(minus(knee, hip), points, minus(mid, top), aside), top);
    put(bone + 1, between(minus(hock, knee), points, minus(ankle, mid), aside), mid);
    put(bone + 2, foot, ankle);
  }
};
/** Where the joint of each bone is while it stands, as `bend` counts from it. */
const JOINT = ((): Float32Array => {
  const out = new Float32Array(BONES * 3);
  const put = (bone: number, { x, y, z }: Vec3): void => {
    out.set([x, y, z], bone * 3);
  };
  put(PELVIS, JOINTS.pelvis);
  put(CHEST, JOINTS.chest);
  put(NECK, JOINTS.neck);
  put(HEAD, JOINTS.head);
  put(JAW, JOINTS.jaw);
  put(EARS[0], { ...JOINTS.ear, x: -JOINTS.ear.x });
  put(EARS[1], JOINTS.ear);
  TAIL.forEach((bone, i) => put(bone, JOINTS.tail[i]!));
  for (const [i, bone] of LEGS.entries())
    for (let k = 0; k < 3; k++) {
      const j = (i > 1 ? HIND : FORE)[k]!;
      put(bone + k, { ...j, x: j.x * (i % 2 === 0 ? -1 : 1) });
    }
  return out;
})();

/** Moves the points of a body along with its bones. `list` holds places, or directions. */
export const clothe = (
  b: Pick<Body, 'bones' | 'share'>,
  { turn, at }: Bones,
  list: Float32Array,
  out: Float32Array,
  directions = false,
): void => {
  for (let i = 0; i < b.share.length; i++) {
    const [x, y, z] = [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!];
    const much = b.share[i]!;
    let [ox, oy, oz] = [0, 0, 0];
    for (let k = 0; k < 2; k++) {
      const w = k === 0 ? 1 - much : much;
      if (w === 0) continue;
      const bone = b.bones[i * 2 + k]!;
      const [m, j] = [bone * 9, bone * 3];
      const px = directions ? x : x - JOINT[j]!;
      const py = directions ? y : y - JOINT[j + 1]!;
      const pz = directions ? z : z - JOINT[j + 2]!;
      const move = directions ? 0 : w;
      ox += w * (turn[m]! * px + turn[m + 1]! * py + turn[m + 2]! * pz) + move * at[j]!;
      oy += w * (turn[m + 3]! * px + turn[m + 4]! * py + turn[m + 5]! * pz) + move * at[j + 1]!;
      oz += w * (turn[m + 6]! * px + turn[m + 7]! * py + turn[m + 8]! * pz) + move * at[j + 2]!;
    }
    out[i * 3] = ox;
    out[i * 3 + 1] = oy;
    out[i * 3 + 2] = oz;
  }
};

/** A dog that changes from one way to hold itself to the next, and is never quite still. */
export class Posture {
  #now: Pose = STANDS;
  #time = 0;

  /** How it holds itself after `dt` seconds of this. */
  next(m: Manner, dt: number): Pose {
    this.#time += dt;
    const t = this.#time;
    const moving = m.speed > 0.05;
    const base: Pose =
      moving && m.holds !== 'sniffs' ? { ...STANDS, tail: POSES[m.holds].tail } : POSES[m.holds];
    this.#now = mix(this.#now, base, (now, to) => damp(now, to, 7, dt));
    const p = this.#now;
    const down = m.holds === 'curls' || m.holds === 'dozes';
    // It breathes, faster with its mouth open.
    const breath = Math.sin(t * lerp(1.9, 13, m.pants)) * lerp(0.004, 0.0025, m.pants);
    const wag = m.wags * Math.sin(t * 17) * 0.62;
    const yaw = down ? 0 : clamp(m.yaw, -1.35, 1.35);
    const up = down ? 0 : clamp(m.up, -0.5, 0.7);
    const shakes = m.holds === 'shakes' ? Math.sin(t * 38) : 0;
    const rubs = m.holds === 'scratches' ? Math.sin(t * 41) : 0;
    const looks: Pose = {
      ...p,
      high: p.high + breath,
      pitch: p.pitch + 0.05 * m.barks,
      roll: p.roll + 0.3 * shakes + 0.012 * wag,
      spineYaw: p.spineYaw - 0.09 * wag,
      neck: p.neck + 0.35 * up + 0.12 * m.barks,
      neckYaw: p.neckYaw + 0.5 * yaw,
      head: p.head + 0.65 * up + 0.2 * m.barks + 0.03 * rubs,
      headYaw: p.headYaw + 0.5 * yaw,
      headRoll: p.headRoll - 0.5 * shakes,
      jaw: p.jaw + 0.55 * m.barks + 0.24 * m.pants,
      tail: p.tail + 0.35 * m.wags * (m.holds === 'stands' || m.holds === 'barks' ? 1 : 0),
      tailYaw: p.tailYaw + wag,
      paws: rubs
        ? [
            p.paws[0],
            p.paws[1],
            p.paws[2],
            [p.paws[3][0], p.paws[3][1] + 0.03 * rubs, p.paws[3][2] - 0.02 * rubs, p.paws[3][3]],
          ]
        : p.paws,
    };
    return moving ? goes(looks, m.speed, m.way) : looks;
  }

  /** It is somewhere else now. */
  jump(holds: Holds): void {
    this.#now = POSES[holds];
  }
}
export const poseOf = (holds: Holds): Pose => POSES[holds];
