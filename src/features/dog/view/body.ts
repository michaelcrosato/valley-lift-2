import { clamp01, lerp, smoothstep, type Vec3 } from '#kernel/index.ts';
import { knit, type Ring, type Skin, type Tube } from '#view/rings.ts';

/**
 * A sheepdog, half a metre high at the shoulder, made of rings of points. It stands on y = 0 and looks to -z. Every point
 * goes along with one bone or two, and pose.ts says where the bones are.
 */
export interface Body extends Skin {
  /** The two bones of each point, and how far it goes along with the second. */
  readonly bones: Uint8Array;
  readonly share: Float32Array;
  /** What it is (see COAT to TONGUE), how long its hair is, metres, and how much sky it sees. */
  readonly look: Float32Array;
}
export const COAT = 0;
export const NOSE = 1;
export const EYE = 2;
export const TONGUE = 3;

/** Its legs in the order of `LEGS`: left and right before, left and right behind. */
export const PELVIS = 0;
export const CHEST = 1;
export const NECK = 2;
export const HEAD = 3;
export const JAW = 4;
export const EARS = [5, 6] as const;
export const TAIL = [7, 8, 9] as const;
/** The first of the three bones of each leg. */
export const LEGS = [10, 13, 16, 19] as const;
export const BONES = 22;

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** Where each of those turns, as it stands. */
export const JOINTS = {
  pelvis: v(0, 0.47, 0.24),
  chest: v(0, 0.47, 0.02),
  neck: v(0, 0.52, -0.23),
  head: v(0, 0.675, -0.365),
  jaw: v(0, 0.652, -0.42),
  ear: v(0.042, 0.728, -0.375),
  tail: [v(0, 0.49, 0.345), v(0, 0.4, 0.455), v(0, 0.29, 0.51)],
} as const;
/** Shoulder, elbow, wrist and where the paw stands. Then hip, knee, hock and paw. For its right side. */
export const FORE = [v(0.075, 0.4, -0.2), v(0.08, 0.26, -0.16), v(0.08, 0.08, -0.205), v(0.08, 0, -0.235)];
export const HIND = [v(0.07, 0.42, 0.24), v(0.085, 0.275, 0.16), v(0.08, 0.145, 0.33), v(0.08, 0, 0.29)];

interface Part extends Tube {
  /** Which bones a point goes with, by its place along the tube, 0 to 1. */
  readonly on: (t: number, ring: Ring) => readonly [first: number, second: number, share: number];
  readonly is?: number;
  /** How long its hair is, metres. */
  readonly hair: (t: number, ring: Ring) => number;
}

const TORSO: readonly Ring[] = [
  [0, 0.445, 0.372, 0.018, 0.03],
  [0, 0.45, 0.355, 0.05, 0.062],
  [0, 0.465, 0.3, 0.084, 0.09],
  [0, 0.48, 0.19, 0.092, 0.103],
  [0, 0.485, 0.07, 0.094, 0.105],
  [0, 0.47, -0.05, 0.106, 0.128],
  [0, 0.458, -0.15, 0.112, 0.148],
  [0, 0.462, -0.24, 0.096, 0.138],
  [0, 0.478, -0.305, 0.064, 0.096],
  [0, 0.485, -0.335, 0.02, 0.03],
];
const THROAT: readonly Ring[] = [
  [0, 0.505, -0.17, 0.08, 0.095],
  [0, 0.55, -0.25, 0.08, 0.092],
  [0, 0.6, -0.305, 0.07, 0.08],
  [0, 0.65, -0.35, 0.056, 0.064],
  [0, 0.685, -0.385, 0.042, 0.046],
];
const SKULL: readonly Ring[] = [
  [0, 0.688, -0.335, 0.018, 0.02],
  [0, 0.692, -0.355, 0.048, 0.044],
  [0, 0.694, -0.395, 0.06, 0.055],
  [0, 0.69, -0.435, 0.056, 0.051],
  [0, 0.678, -0.468, 0.041, 0.04],
  [0, 0.668, -0.5, 0.03, 0.029],
  [0, 0.662, -0.54, 0.026, 0.024],
  [0, 0.659, -0.572, 0.02, 0.019],
  [0, 0.659, -0.584, 0.008, 0.008],
];
const CHIN: readonly Ring[] = [
  [0, 0.647, -0.43, 0.03, 0.014],
  [0, 0.64, -0.47, 0.025, 0.012],
  [0, 0.636, -0.52, 0.02, 0.01],
  [0, 0.636, -0.555, 0.014, 0.008],
  [0, 0.638, -0.566, 0.004, 0.003],
];
const LICK: readonly Ring[] = [
  [0, 0.65, -0.46, 0.014, 0.003],
  [0, 0.648, -0.5, 0.017, 0.003],
  [0, 0.646, -0.545, 0.016, 0.003],
  [0, 0.644, -0.56, 0.006, 0.002],
];
const SNOUT: readonly Ring[] = [
  [0, 0.668, -0.572, 0.006, 0.006],
  [0, 0.669, -0.582, 0.014, 0.011],
  [0, 0.668, -0.592, 0.011, 0.009],
  [0, 0.667, -0.597, 0.003, 0.003],
];
/** One ear stands up, and the tip of the other has given up on that. */
const ear = (s: number): readonly Ring[] =>
  s < 0
    ? [
        [-0.034, 0.722, -0.372, 0.012, 0.012],
        [-0.043, 0.742, -0.372, 0.024, 0.013],
        [-0.055, 0.777, -0.37, 0.018, 0.009],
        [-0.062, 0.812, -0.37, 0.003, 0.003],
      ]
    : [
        [0.034, 0.722, -0.372, 0.012, 0.012],
        [0.045, 0.742, -0.372, 0.025, 0.013],
        [0.062, 0.768, -0.376, 0.021, 0.01],
        [0.078, 0.768, -0.395, 0.016, 0.008],
        [0.09, 0.745, -0.408, 0.003, 0.003],
      ];
const eye = (s: number): readonly Ring[] => [
  [s * 0.034, 0.7, -0.452, 0.009, 0.008],
  [s * 0.0425, 0.7015, -0.4585, 0.0105, 0.009],
  [s * 0.0475, 0.702, -0.462, 0.005, 0.0045],
];
const BRUSH: readonly Ring[] = [
  [0, 0.49, 0.335, 0.032, 0.034],
  [0, 0.45, 0.41, 0.033, 0.034],
  [0, 0.385, 0.465, 0.036, 0.038],
  [0, 0.31, 0.502, 0.038, 0.042],
  [0, 0.24, 0.525, 0.028, 0.032],
  [0, 0.19, 0.53, 0.006, 0.008],
];
const foreleg = (s: number): readonly Ring[] => [
  [s * 0.062, 0.46, -0.185, 0.04, 0.07],
  [s * 0.078, 0.37, -0.19, 0.04, 0.058],
  [s * 0.08, 0.265, -0.165, 0.028, 0.038],
  [s * 0.08, 0.18, -0.182, 0.02, 0.024],
  [s * 0.08, 0.09, -0.203, 0.017, 0.02],
  [s * 0.08, 0.05, -0.212, 0.019, 0.022],
  [s * 0.08, 0.024, -0.226, 0.023, 0.023],
  [s * 0.08, 0.017, -0.25, 0.022, 0.016],
  [s * 0.08, 0.012, -0.27, 0.01, 0.008],
];
const hindleg = (s: number): readonly Ring[] => [
  [s * 0.05, 0.455, 0.25, 0.02, 0.04],
  [s * 0.075, 0.38, 0.215, 0.047, 0.08],
  [s * 0.085, 0.29, 0.18, 0.036, 0.055],
  [s * 0.083, 0.215, 0.245, 0.024, 0.032],
  [s * 0.08, 0.15, 0.322, 0.018, 0.022],
  [s * 0.08, 0.09, 0.318, 0.016, 0.019],
  [s * 0.08, 0.045, 0.306, 0.019, 0.022],
  [s * 0.08, 0.018, 0.284, 0.022, 0.017],
  [s * 0.08, 0.012, 0.258, 0.01, 0.008],
];

/** From one bone to the next over a stretch of a tube. */
const along =
  (...bones: readonly (readonly [bone: number, from: number, to: number])[]): Part['on'] =>
  (t) => {
    const i = Math.max(
      0,
      bones.findLastIndex(([, from]) => t > from),
    );
    const [bone, from, to] = bones[i]!;
    return [bones[Math.max(0, i - 1)]![0], bone, smoothstep(from, to, t)];
  };
const only = (bone: number): Part['on'] => {
  const all = [bone, bone, 0] as const;
  return () => all;
};

const parts = (): readonly Part[] => {
  const bare = (): number => 0;
  const out: Part[] = [
    {
      ...{ rings: TORSO, sides: 18, lumps: 0.008 },
      on: (_, [, , z]) => [PELVIS, CHEST, smoothstep(0.14, -0.1, z)],
      hair: (_, [, , z]) => lerp(0.024, 0.036, smoothstep(0.05, -0.22, z)),
    },
    {
      ...{ rings: THROAT, sides: 14, lumps: 0.008 },
      on: along([CHEST, 0, 1], [NECK, 0.02, 0.4], [HEAD, 0.6, 1]),
      hair: (t) => lerp(0.036, 0.012, smoothstep(0.35, 0.95, t)),
    },
    { ...{ rings: SKULL, sides: 14 }, on: only(HEAD), hair: (t) => 0.007 * smoothstep(0.62, 0.3, t) },
    { ...{ rings: CHIN, sides: 8 }, on: only(JAW), hair: bare },
    { ...{ rings: LICK, sides: 6 }, on: only(JAW), is: TONGUE, hair: bare },
    { ...{ rings: SNOUT, sides: 8 }, on: only(HEAD), is: NOSE, hair: bare },
    {
      ...{ rings: BRUSH, sides: 10, lumps: 0.006 },
      on: along([PELVIS, 0, 1], [TAIL[0], 0, 0.15], [TAIL[1], 0.2, 0.42], [TAIL[2], 0.5, 0.75]),
      hair: (t) => 0.016 + 0.034 * smoothstep(0.05, 0.5, t) * smoothstep(1.05, 0.85, t),
    },
  ];
  for (const s of [-1, 1]) {
    out.push({
      ...{ rings: ear(s), sides: 7 },
      on: along([HEAD, 0, 1], [EARS[s < 0 ? 0 : 1], 0, 0.4]),
      hair: (t) => 0.007 * smoothstep(1, 0.6, t),
    });
    out.push({ ...{ rings: eye(s), sides: 8 }, on: only(HEAD), is: EYE, hair: bare });
  }
  for (const [i, bone] of LEGS.entries()) {
    const s = i % 2 === 0 ? -1 : 1;
    const hind = i > 1;
    out.push({
      ...{ rings: hind ? hindleg(s) : foreleg(s), sides: 9 },
      on: hind
        ? along([PELVIS, 0, 1], [bone, 0, 0.1], [bone + 1, 0.18, 0.33], [bone + 2, 0.44, 0.56])
        : along([CHEST, 0, 1], [bone, 0, 0.14], [bone + 1, 0.18, 0.33], [bone + 2, 0.44, 0.56]),
      hair: (_, [, y]) =>
        0.003 * smoothstep(0.03, 0.08, y) + (hind ? 0.02 : 0.014) * smoothstep(0.2, 0.34, y),
    });
  }
  return out;
};

export const body = (): Body => {
  const all = parts();
  const bones: number[] = [];
  const share: number[] = [];
  const look: number[] = [];
  const knitted = knit(all, 810, ({ y, z, t, ring }, l) => {
    const p = all[l]!;
    const [first, second, much] = p.on(t, ring);
    bones.push(first, second);
    share.push(clamp01(much));
    // Its belly and the inside of its legs see little of the sky.
    const under = l === 0 || p.sides === 9 ? lerp(0.45, 1, smoothstep(0.32, 0.5, y + 0.1 * Math.abs(z))) : 1;
    look.push(p.is ?? COAT, p.hair(t, ring), y < 0.2 ? 0.85 : under);
  });
  return {
    ...knitted,
    bones: new Uint8Array(bones),
    share: new Float32Array(share),
    look: new Float32Array(look),
  };
};
