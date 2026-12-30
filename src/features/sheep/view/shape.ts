import { hash2, lerp, smoothstep } from '#kernel/index.ts';

/**
 * A sheep, made of rings of points: a barrel of wool on four thin legs, a neck, a narrow face, two ears and a tail. It
 * stands on y = 0 and looks to -z with its head up. What bends how far is written on each point, and view.ts bends it.
 */
export interface Shape {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  /** What it is (see WOOL to EYE), how far it goes with the neck, and with the head, and how much sky it sees. */
  readonly skin: Float32Array;
  /** How far it goes with a leg, where the hip of that is, and when it steps: walking, and running, in strides. */
  readonly leg: Float32Array;
  readonly index: Uint16Array;
}
export const WOOL = 0;
export const FACE = 1;
export const HOOF = 2;
export const EYE = 3;

/** Where the neck begins and where the head hangs on it: y and z. */
export const NECK = [0.62, -0.36] as const;
export const POLL = [0.93, -0.61] as const;
/** How high the hips are. */
export const HIP = 0.5;
/** How far the neck and the head turn from looking about to eating, radians, and the head back again. */
export const BOWS = 2.02;
export const NODS = 0.98;

/** One ring: where its middle is, half as wide and half as high as it is. */
type Ring = readonly [x: number, y: number, z: number, wide: number, high: number];
interface Limb {
  readonly rings: readonly Ring[];
  readonly sides: number;
  /** For a ring's place in the row, 0 to 1. */
  readonly of: (t: number, ring: Ring) => { kind: number; neck?: number; head?: number; ao?: number };
  readonly leg?: { readonly z: number; readonly walks: number; readonly runs: number };
  /** How lumpy it is, metres. */
  readonly lumps?: number;
}

/** Its body from the tail to the chest. */
const BODY: readonly Ring[] = [
  [0, 0.61, 0.53, 0.05, 0.055],
  [0, 0.61, 0.5, 0.145, 0.15],
  [0, 0.6, 0.42, 0.215, 0.215],
  [0, 0.59, 0.3, 0.255, 0.25],
  [0, 0.58, 0.1, 0.268, 0.262],
  [0, 0.58, -0.1, 0.262, 0.257],
  [0, 0.59, -0.27, 0.232, 0.242],
  [0, 0.61, -0.385, 0.182, 0.2],
  [0, 0.63, -0.455, 0.118, 0.14],
  [0, 0.635, -0.485, 0.04, 0.05],
];
const THROAT: readonly Ring[] = [
  [0, 0.62, -0.3, 0.135, 0.15],
  [0, 0.7, -0.4, 0.125, 0.14],
  [0, 0.79, -0.48, 0.105, 0.12],
  [0, 0.87, -0.545, 0.092, 0.105],
  [0, 0.935, -0.6, 0.085, 0.09],
  [0, 0.965, -0.625, 0.05, 0.05],
];
const HEAD: readonly Ring[] = [
  [0, 0.945, -0.575, 0.035, 0.035],
  [0, 0.94, -0.61, 0.07, 0.08],
  [0, 0.912, -0.665, 0.076, 0.092],
  [0, 0.868, -0.735, 0.062, 0.077],
  [0, 0.818, -0.8, 0.047, 0.06],
  [0, 0.783, -0.843, 0.042, 0.05],
  [0, 0.766, -0.862, 0.02, 0.025],
];
/** The wool on its forehead. */
const TUFT: readonly Ring[] = [
  [0, 0.99, -0.565, 0.03, 0.02],
  [0, 1.0, -0.6, 0.06, 0.04],
  [0, 0.99, -0.64, 0.055, 0.036],
  [0, 0.965, -0.675, 0.02, 0.014],
];
const ear = (s: number): readonly Ring[] => [
  [s * 0.055, 0.955, -0.625, 0.014, 0.012],
  [s * 0.1, 0.96, -0.615, 0.036, 0.013],
  [s * 0.155, 0.94, -0.605, 0.034, 0.011],
  [s * 0.205, 0.91, -0.6, 0.007, 0.006],
];
const eye = (s: number): readonly Ring[] => [
  [s * 0.063, 0.925, -0.69, 0.004, 0.004],
  [s * 0.069, 0.925, -0.69, 0.014, 0.013],
  [s * 0.078, 0.925, -0.69, 0.004, 0.004],
];
const TAIL: readonly Ring[] = [
  [0, 0.7, 0.48, 0.035, 0.03],
  [0, 0.675, 0.535, 0.04, 0.033],
  [0, 0.59, 0.56, 0.036, 0.03],
  [0, 0.5, 0.555, 0.014, 0.014],
];
const legs = (hind: boolean, s: number): readonly Ring[] => {
  const z = hind ? 0.32 : -0.27;
  const [back, x] = [hind ? 1 : 0, s * (hind ? 0.125 : 0.115)];
  return [
    [x * 0.8, 0.5, z, 0.075, 0.1],
    [x, 0.4, z + 0.01 * back, 0.06, 0.078],
    [x, 0.3, z + 0.045 * back, 0.036, 0.044],
    [x, 0.21, z + 0.065 * back, 0.027, 0.032],
    [x, 0.09, z + 0.025 * back, 0.021, 0.024],
    [x, 0.045, z - 0.005, 0.028, 0.034],
    [x, 0, z - 0.02, 0.031, 0.04],
  ];
};

/** What it is made of. `fine` is 0 for one far away, which has no ears and stands on four sticks, and 2 for one close by. */
const limbs = (fine: 0 | 1 | 2): readonly Limb[] => {
  const few = <T>(rings: readonly T[], keep: readonly number[]): readonly T[] =>
    fine === 0 ? keep.map((i) => rings[i]!) : rings;
  const by = (a: number, b: number, c: number): number => [a, b, c][fine]!;
  const out: Limb[] = [
    {
      rings: few(BODY, [0, 2, 4, 7, 9]),
      sides: by(6, 10, 18),
      lumps: by(0, 0.01, 0.017),
      of: () => ({ kind: WOOL }),
    },
    {
      rings: few(THROAT, [0, 2, 5]),
      sides: by(4, 8, 12),
      lumps: by(0, 0.006, 0.012),
      of: (t) => ({ kind: WOOL, neck: smoothstep(0, 0.55, t), head: smoothstep(0.55, 1, t) }),
    },
    {
      rings: few(HEAD, [0, 2, 4, 6]),
      sides: by(4, 7, 12),
      of: () => ({ kind: FACE, neck: 1, head: 1 }),
    },
  ];
  for (const hind of [true, false])
    for (const s of [-1, 1])
      out.push({
        rings: few(legs(hind, s), [1, 3, 6]),
        sides: by(3, 5, 8),
        of: (_, [, y]) => ({
          kind: y > 0.33 ? WOOL : y > 0.05 ? FACE : HOOF,
          ao: 0.55 + 0.45 * smoothstep(0.42, 0.15, y),
        }),
        leg: {
          z: hind ? 0.32 : -0.27,
          // Left behind, left before, right behind, right before. Running, both hind legs push and both forelegs reach.
          walks: (hind ? 0 : 0.25) + (s < 0 ? 0 : 0.5),
          runs: (hind ? 0 : 0.45) + (s < 0 ? 0 : 0.09),
        },
      });
  if (fine > 0) {
    out.push({ rings: TAIL, sides: by(0, 5, 7), of: () => ({ kind: WOOL }) });
    for (const s of [-1, 1])
      out.push({ rings: ear(s), sides: by(0, 4, 6), of: () => ({ kind: FACE, neck: 1, head: 1 }) });
  }
  if (fine > 1) {
    out.push({ rings: TUFT, sides: 8, lumps: 0.012, of: () => ({ kind: WOOL, neck: 1, head: 1 }) });
    for (const s of [-1, 1])
      out.push({ rings: eye(s), sides: 6, of: () => ({ kind: EYE, neck: 1, head: 1 }) });
  }
  return out;
};

export const shape = (fine: 0 | 1 | 2): Shape => {
  const position: number[] = [];
  const skin: number[] = [];
  const leg: number[] = [];
  const index: number[] = [];
  for (const [l, limb] of limbs(fine).entries()) {
    const { rings, sides } = limb;
    const first = position.length / 3;
    for (const [i, ring] of rings.entries()) {
      const [x, y, z, wide, high] = ring;
      const [a, b] = [rings[Math.max(0, i - 1)]!, rings[Math.min(rings.length - 1, i + 1)]!];
      // The ring stands across the way the limb goes. `u` lies as level as it can.
      const w = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const long = Math.hypot(w[0]!, w[1]!, w[2]!);
      const [wx, wy, wz] = [w[0]! / long, w[1]! / long, w[2]! / long];
      const level = Math.abs(wx) > 0.7;
      const flat = level ? Math.hypot(wx, wz) : Math.hypot(wy, wz);
      const u = level ? [-wz / flat, 0, wx / flat] : [1, 0, 0];
      const v = [wy * u[2]! - wz * u[1]!, wz * u[0]! - wx * u[2]!, wx * u[1]! - wy * u[0]!];
      const t = i / (rings.length - 1);
      const { kind, neck = 0, head = 0, ao } = limb.of(t, ring);
      for (let k = 0; k < sides; k++) {
        const at = ((k + (i % 2) * 0.5) / sides) * Math.PI * 2;
        const lump = 1 + ((limb.lumps ?? 0) * (hash2(k, i, 700 + l) - 0.5) * 2) / Math.max(wide, 0.05);
        const [c, s] = [Math.cos(at) * wide * lump, Math.sin(at) * high * lump];
        const y1 = y + u[1]! * c + v[1]! * s;
        position.push(x + u[0]! * c + v[0]! * s, y1, z + u[2]! * c + v[2]! * s);
        // Little light gets under a sheep.
        const sky = ao ?? (kind === WOOL && neck === 0 ? lerp(0.5, 1, smoothstep(0.34, 0.62, y1)) : 1);
        skin.push(kind, neck, head, sky);
        if (limb.leg) {
          leg.push(smoothstep(0.52, 0.36, y1), limb.leg.z, limb.leg.walks, limb.leg.runs);
        } else leg.push(0, 0, 0, 0);
        if (i === rings.length - 1) continue;
        const [p, q] = [first + i * sides, first + (i + 1) * sides];
        const n = (k + 1) % sides;
        // The rings are turned by half a side against each other, now this way and now that.
        if (i % 2 === 0) index.push(p + k, p + n, q + k, p + n, q + n, q + k);
        else index.push(p + k, q + n, q + k, p + k, p + n, q + n);
      }
    }
    // A lid on each end.
    for (const [ring, back] of [
      [0, true],
      [rings.length - 1, false],
    ] as const)
      for (let k = 1; k + 1 < sides; k++) {
        const o = first + ring * sides;
        index.push(o, o + (back ? k + 1 : k), o + (back ? k : k + 1));
      }
  }
  const normal = new Float32Array(position.length);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const e = [0, 1, 2].map((k) => position[b + k]! - position[a + k]!);
    const f = [0, 1, 2].map((k) => position[c + k]! - position[a + k]!);
    const n = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k++) normal[at + k]! += n[k]!;
  }
  for (let i = 0; i < normal.length; i += 3) {
    const l = Math.hypot(normal[i]!, normal[i + 1]!, normal[i + 2]!) || 1;
    for (let k = 0; k < 3; k++) normal[i + k]! /= l;
  }
  return {
    position: new Float32Array(position),
    normal,
    skin: new Float32Array(skin),
    leg: new Float32Array(leg),
    index: new Uint16Array(index),
  };
};
