import { clamp01, lerp, smoothstep } from '#kernel/index.ts';
import { knit, type Ring, type Skin, type Tube } from '#view/rings.ts';

/**
 * A cow of the mountains, made of rings of points: a long barrel on short legs, a straight back with the hips standing
 * out of it, a heavy head with horns, and a bell. She stands on y = 0 and looks to -z with her head up. What bends how
 * far is written on each point, and view.ts bends it.
 */
export interface Shape extends Skin {
  /** What it is (see UDDER to STRAP), how far it goes with the neck, and with the head, and how much sky it sees. */
  readonly skin: Float32Array;
  /** How far it goes with a leg, where the hip of that is, when it steps, in strides, and how far it sways with the tail. */
  readonly leg: Float32Array;
}
/** Hooves and udder grow out of her hide, so they are its neighbours: in between is either one or the other. */
export const UDDER = -1;
export const HIDE = 0;
export const HOOF = 1;
export const HORN = 2;
export const EYE = 3;
export const BELL = 4;
export const STRAP = 5;

/** Where the neck begins and where the head hangs on it: y and z. */
export const NECK = [0.98, -0.56] as const;
export const POLL = [1.36, -1.06] as const;
/** Where the bell hangs on its strap, and where the tail begins. */
export const RINGS = [1.055, -0.905] as const;
export const TAILS = [1.14, 0.8] as const;
/** How high the hips are, and the joints further down: of the forelegs, and of the hind legs. Height, and z. */
export const HIP = 0.82;
export const KNEE = [0.4, -0.495] as const;
export const HOCK = [0.45, 0.71] as const;
/** How far the neck and the head turn from looking about to eating, radians, and the head back again. */
export const BOWS = 1.62;
export const NODS = 0.72;

interface Limb extends Tube {
  /** For a ring's place in the row, 0 to 1. */
  readonly of: (t: number, ring: Ring) => { kind: number; neck?: number; head?: number; ao?: number };
  readonly leg?: { readonly z: number; readonly walks: number };
}

/** Her body from the tail to the breast. */
const BODY: readonly Ring[] = [
  [0, 1.07, 0.84, 0.05, 0.06],
  [0, 1.06, 0.815, 0.13, 0.145],
  [0, 1.035, 0.74, 0.2, 0.215],
  [0, 1.01, 0.62, 0.24, 0.27],
  [0, 0.985, 0.48, 0.262, 0.298],
  [0, 0.965, 0.32, 0.268, 0.31],
  [0, 0.945, 0.14, 0.292, 0.327],
  [0, 0.932, -0.06, 0.306, 0.342],
  [0, 0.938, -0.24, 0.29, 0.345],
  [0, 0.955, -0.4, 0.257, 0.335],
  [0, 0.968, -0.54, 0.226, 0.315],
  [0, 0.972, -0.66, 0.19, 0.272],
  [0, 0.965, -0.75, 0.135, 0.2],
  [0, 0.955, -0.8, 0.06, 0.09],
];
/** Her hips stand out, her ribs hang, and along her back one could stand a glass of milk. */
const swells = (at: number, t: number): number => {
  const [side, down] = [Math.abs(Math.cos(at)), Math.sin(at)];
  const corner = (2 * side * Math.abs(down)) ** 1.5;
  if (down > 0) return 1 + 0.06 * corner * smoothstep(0.1, 0.35, t);
  const hooks = smoothstep(0.16, 0.3, t) * smoothstep(0.42, 0.33, t);
  const loins = smoothstep(0.02, 0.2, t) * smoothstep(0.6, 0.4, t);
  const ribs = smoothstep(0.42, 0.6, t);
  return 1 + corner * (0.09 * loins + 0.19 * hooks - 0.05 * ribs) + 0.03 * smoothstep(0.93, 1, -down);
};
const THROAT: readonly Ring[] = [
  [0, 1.0, -0.4, 0.19, 0.275],
  [0, 1.035, -0.55, 0.165, 0.265],
  [0, 1.09, -0.69, 0.128, 0.225],
  [0, 1.16, -0.81, 0.101, 0.18],
  [0, 1.235, -0.915, 0.086, 0.148],
  [0, 1.305, -1.0, 0.08, 0.122],
  [0, 1.345, -1.055, 0.07, 0.095],
  [0, 1.365, -1.085, 0.04, 0.05],
];
const HEAD: readonly Ring[] = [
  [0, 1.378, -1.03, 0.04, 0.035],
  [0, 1.37, -1.055, 0.088, 0.078],
  [0, 1.338, -1.1, 0.112, 0.112],
  [0, 1.285, -1.155, 0.119, 0.124],
  [0, 1.22, -1.222, 0.098, 0.114],
  [0, 1.15, -1.293, 0.076, 0.093],
  [0, 1.085, -1.358, 0.07, 0.08],
  [0, 1.035, -1.408, 0.081, 0.08],
  [0, 1.005, -1.438, 0.078, 0.072],
  [0, 0.985, -1.457, 0.042, 0.04],
];
const ear = (s: number): readonly Ring[] => [
  [s * 0.075, 1.338, -1.05, 0.016, 0.02],
  [s * 0.115, 1.342, -1.045, 0.019, 0.032],
  [s * 0.17, 1.338, -1.035, 0.018, 0.05],
  [s * 0.23, 1.322, -1.025, 0.014, 0.046],
  [s * 0.28, 1.3, -1.02, 0.006, 0.012],
];
const horn = (s: number): readonly Ring[] => [
  [s * 0.05, 1.39, -1.07, 0.032, 0.032],
  [s * 0.1, 1.405, -1.072, 0.031, 0.031],
  [s * 0.158, 1.417, -1.09, 0.027, 0.027],
  [s * 0.205, 1.437, -1.125, 0.022, 0.022],
  [s * 0.222, 1.478, -1.163, 0.016, 0.016],
  [s * 0.212, 1.528, -1.18, 0.005, 0.005],
];
const eye = (s: number): readonly Ring[] => [
  [s * 0.096, 1.3, -1.178, 0.007, 0.007],
  [s * 0.112, 1.3, -1.178, 0.027, 0.023],
  [s * 0.127, 1.3, -1.178, 0.008, 0.007],
];
const TAIL: readonly Ring[] = [
  [0, 1.205, 0.73, 0.035, 0.03],
  [0, 1.195, 0.8, 0.04, 0.035],
  [0, 1.13, 0.856, 0.032, 0.03],
  [0, 0.98, 0.878, 0.021, 0.02],
  [0, 0.76, 0.884, 0.015, 0.015],
  [0, 0.56, 0.88, 0.014, 0.014],
  [0, 0.48, 0.878, 0.032, 0.03],
  [0, 0.36, 0.876, 0.042, 0.038],
  [0, 0.25, 0.874, 0.03, 0.028],
  [0, 0.19, 0.874, 0.006, 0.006],
];
const BAG: readonly Ring[] = [
  [0, 0.82, 0.34, 0.1, 0.1],
  [0, 0.74, 0.345, 0.145, 0.17],
  [0, 0.655, 0.35, 0.155, 0.185],
  [0, 0.585, 0.355, 0.132, 0.16],
  [0, 0.545, 0.358, 0.075, 0.095],
  [0, 0.538, 0.358, 0.02, 0.025],
];
const teat = (x: number, z: number): readonly Ring[] => [
  [x, 0.58, z, 0.016, 0.016],
  [x, 0.54, z, 0.014, 0.014],
  [x, 0.5, z, 0.011, 0.011],
  [x, 0.49, z, 0.004, 0.004],
];
const fore = (s: number): readonly Ring[] => [
  [s * 0.125, 0.95, -0.49, 0.07, 0.13],
  [s * 0.16, 0.82, -0.5, 0.078, 0.138],
  [s * 0.168, 0.69, -0.498, 0.068, 0.1],
  [s * 0.168, 0.57, -0.49, 0.053, 0.07],
  [s * 0.166, 0.47, -0.492, 0.042, 0.05],
  [s * 0.166, 0.4, -0.497, 0.045, 0.05],
  [s * 0.166, 0.34, -0.492, 0.033, 0.037],
  [s * 0.166, 0.2, -0.49, 0.028, 0.032],
  [s * 0.166, 0.125, -0.492, 0.037, 0.043],
  [s * 0.166, 0.085, -0.505, 0.034, 0.04],
  [s * 0.166, 0.062, -0.51, 0.046, 0.056],
  [s * 0.166, 0, -0.525, 0.055, 0.07],
];
const hind = (s: number): readonly Ring[] => [
  [s * 0.12, 1.05, 0.61, 0.07, 0.13],
  [s * 0.152, 0.94, 0.595, 0.094, 0.185],
  [s * 0.18, 0.8, 0.575, 0.092, 0.198],
  [s * 0.184, 0.68, 0.59, 0.07, 0.15],
  [s * 0.178, 0.57, 0.645, 0.05, 0.096],
  [s * 0.174, 0.49, 0.7, 0.041, 0.064],
  [s * 0.174, 0.43, 0.718, 0.041, 0.055],
  [s * 0.174, 0.34, 0.698, 0.031, 0.04],
  [s * 0.174, 0.2, 0.672, 0.03, 0.036],
  [s * 0.174, 0.125, 0.662, 0.038, 0.046],
  [s * 0.174, 0.085, 0.645, 0.034, 0.042],
  [s * 0.174, 0.062, 0.64, 0.046, 0.058],
  [s * 0.174, 0, 0.625, 0.055, 0.073],
];
const clapper: readonly Ring[] = [
  [0, 1.075, -0.905, 0.018, 0.012],
  [0, 1.055, -0.905, 0.034, 0.026],
  [0, 1.035, -0.905, 0.056, 0.045],
  [0, 0.975, -0.905, 0.068, 0.056],
  [0, 0.91, -0.905, 0.082, 0.068],
  [0, 0.902, -0.905, 0.06, 0.046],
];
/** Round her neck, where the bell hangs on it: across the neck, and a little further out than her hide. */
const collar = (): readonly Ring[] => {
  const [a, b] = [THROAT[3]!, THROAT[4]!];
  return [-0.16, -0.14, 0.14, 0.16].map((d, i) => {
    const t = 0.5 + d;
    const out = i === 0 || i === 3 ? 0.985 : 1.045;
    const at = (k: 0 | 1 | 2 | 3 | 4): number => lerp(a[k], b[k], t);
    return [0, at(1), at(2), at(3) * out + 0.002, at(4) * out] as const;
  });
};

/** What she is made of. `fine` is 0 for one far away, who has no ears and stands on four sticks, and 2 for one close by. */
const limbs = (fine: 0 | 1 | 2): readonly Limb[] => {
  const few = <T>(rings: readonly T[], far: readonly number[], near?: readonly number[]): readonly T[] => {
    const keep = [far, near ?? [...rings.keys()], [...rings.keys()]][fine]!;
    return keep.map((i) => rings[i]!);
  };
  const by = (a: number, b: number, c: number): number => [a, b, c][fine]!;
  const out: Limb[] = [
    {
      rings: few(BODY, [0, 2, 4, 7, 10, 13], [0, 1, 2, 4, 6, 8, 10, 11, 12, 13]),
      sides: by(7, 12, 26),
      swells,
      of: () => ({ kind: HIDE }),
    },
    {
      rings: few(THROAT, [0, 2, 5, 7]),
      sides: by(4, 8, 16),
      // The skin under her throat hangs down in a fold.
      swells: (at, t) =>
        1 +
        0.1 * smoothstep(0.86, 1, Math.sin(at)) * smoothstep(0, 0.3, t) * smoothstep(0.85, 0.5, t) -
        0.1 * Math.abs(Math.sin(2 * at)) * smoothstep(0.1, 0.4, t),
      of: (t) => ({ kind: HIDE, neck: smoothstep(0, 0.5, t), head: smoothstep(0.6, 1, t) }),
    },
    {
      rings: few(HEAD, [0, 2, 4, 7, 9]),
      sides: by(4, 8, 16),
      // Her brow is flat, and her jaw narrower than that.
      swells: (at, t) =>
        1 + Math.abs(Math.sin(2 * at)) * lerp(Math.sin(at) < 0 ? 0.12 : -0.06, 0.06, smoothstep(0.5, 0.8, t)),
      of: () => ({ kind: HIDE, neck: 1, head: 1 }),
    },
    {
      rings: few(BAG, [0, 2, 4, 5]),
      sides: by(4, 8, 14),
      of: (_, [, y]) => ({ kind: y > 0.76 ? HIDE : UDDER, ao: 0.6 }),
    },
  ];
  for (const back of [true, false])
    for (const s of [-1, 1])
      out.push({
        rings: few((back ? hind : fore)(s), back ? [0, 2, 4, 6, 12] : [0, 2, 5, 11]),
        sides: by(3, 6, 12),
        of: (_, [, y]) => ({
          kind: y > 0.063 ? HIDE : HOOF,
          ao: 0.6 + 0.4 * smoothstep(0.62, 0.3, y),
        }),
        // Left behind, left before, right behind, right before.
        leg: { z: back ? 0.6 : -0.49, walks: (back ? 0 : 0.25) + (s < 0 ? 0 : 0.5) },
      });
  out.push({ rings: few(TAIL, [1, 3, 5, 7, 9]), sides: by(3, 5, 8), of: () => ({ kind: HIDE }) });
  for (const s of [-1, 1]) {
    out.push({
      rings: few(horn(s), [0, 3, 5]),
      sides: by(3, 5, 8),
      of: () => ({ kind: HORN, neck: 1, head: 1 }),
    });
    if (fine > 0)
      out.push({ rings: ear(s), sides: by(0, 5, 8), of: () => ({ kind: HIDE, neck: 1, head: 1 }) });
  }
  if (fine > 0) {
    out.push({ rings: clapper, sides: by(0, 6, 12), of: () => ({ kind: BELL, neck: 1 }) });
    out.push({ rings: collar(), sides: by(0, 8, 16), of: () => ({ kind: STRAP, neck: 1 }) });
  }
  if (fine > 1)
    for (const s of [-1, 1]) {
      out.push({ rings: eye(s), sides: 8, of: () => ({ kind: EYE, neck: 1, head: 1 }) });
      for (const z of [0.29, 0.415])
        out.push({ rings: teat(s * 0.062, z), sides: 6, of: () => ({ kind: UDDER, ao: 0.6 }) });
    }
  return out;
};

export const shape = (fine: 0 | 1 | 2): Shape => {
  const all = limbs(fine);
  const skin: number[] = [];
  const leg: number[] = [];
  const { position, normal, index } = knit(all, 720, ({ y, z, ring, t }, l) => {
    const { of, leg: moves, rings } = all[l]!;
    const { kind, neck = 0, head = 0, ao } = of(t, ring);
    // Little light gets under a cow.
    const sky = ao ?? (kind === HIDE && neck === 0 ? lerp(0.45, 1, smoothstep(0.62, 1, y)) : 1);
    skin.push(kind, neck, head, sky);
    const sways = rings[0]![1] > 1.1 && z > 0.7 && !moves ? clamp01((TAILS[0] - y) / 0.95) : 0;
    if (moves) leg.push(smoothstep(0.98, 0.66, y), moves.z, moves.walks, 0);
    else leg.push(0, 0, 0, sways);
  });
  // She stands flat on her feet, even if the last ring of a leg leans.
  for (let i = 1; i < position.length; i += 3) position[i] = Math.max(0, position[i]!);
  // Where her legs go into her body there is no edge, only hide: up there they look the way her side looks.
  for (let i = 0; i < normal.length; i += 3) {
    const [x, y] = [position[i]!, position[i + 1]!];
    const k = leg[(i / 3) * 4]! === 0 ? 0 : 0.85 * smoothstep(0.62, 0.86, y);
    if (k === 0) continue;
    const n = [Math.sign(x), 0.9 * (y - 1), 0].map((a, j) => lerp(normal[i + j]!, a, k));
    const long = Math.hypot(...n) || 1;
    normal.set(
      n.map((a) => a / long),
      i,
    );
  }
  return { position, normal, index, skin: new Float32Array(skin), leg: new Float32Array(leg) };
};
