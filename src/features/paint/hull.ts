import { clamp01, lerp } from '#kernel/index.ts';

export type Side = 'left' | 'right';

/** Where somebody stands who paints a helicopter, in its axes, and how much of one side they do from there, 0 to 1. */
export interface Stand {
  readonly x: number;
  readonly z: number;
  /** How high above the ground the middle of it is, and how far up and down from there the brush goes. */
  readonly high: number;
  readonly sway: number;
  readonly from: number;
  readonly to: number;
}

/** From one step to the next, metres behind the mast. The boom is thin, and goes quickly. */
const STEPS = [-4.08, -3.3, -2.4, -1.5, -0.6, 0.3, 1.2, 2.2, 3.4, 4.7, 6.2, 8.5] as const;
/** How far from the middle of it one stands, so far behind the mast. */
const BESIDE = [
  [-3.9, 0.86],
  [-2.1, 1.42],
  [1.9, 1.45],
  [3, 1.15],
  [4.4, 0.85],
  [8, 0.75],
] as const;
const beside = (z: number): number => {
  const i = BESIDE.findIndex(([at]) => at > z);
  if (i <= 0) return i < 0 ? BESIDE.at(-1)![1] : BESIDE[0][1];
  const [[z0, x0], [z1, x1]] = [BESIDE[i - 1]!, BESIDE[i]!];
  return lerp(x0, x1, (z - z0) / (z1 - z0));
};
/** Where the boom begins, and with it what is above their heads. */
const BOOM = 2.2;

/**
 * How far along the skin that is, 0 at the nose and 1 at the tail, as assets/heron/heron.py lays it out, and how much of a
 * coat reaches it, as `coated` in src/view/solid.ts has it.
 */
const along = (z: number): number => (z < BOOM ? ((z + 4.08) / 6.28) * 0.7 : 0.7 + ((z - BOOM) / 6.3) * 0.3);
const reach = (z: number): number => clamp01((along(z) + 0.045) / 1.12);

/** The brush goes from the middle to their right, so they stand a little to the left of what they paint. */
const LEFT = 0.11;

const stands = (side: Side): Stand[] => {
  const s = side === 'left' ? -1 : 1;
  return STEPS.slice(0, -1).map((z, i) => {
    const to = STEPS[i + 1]!;
    const at = (z + to) / 2;
    return {
      x: s * beside(at),
      z: at + s * LEFT,
      ...(at > BOOM ? { high: 1.95, sway: 0.16 } : { high: 1.22, sway: 0.42 }),
      from: i === 0 ? 0 : reach(z),
      to: i === STEPS.length - 2 ? 1 : reach(to),
    };
  });
};
const STANDS = { left: stands('left'), right: stands('right') } as const;

/** Where they stand when one side is done so far. */
export const standFor = (side: Side, done: number): Stand =>
  STANDS[side].find((s) => s.to > done + 1e-4) ?? STANDS[side].at(-1)!;

/** So far to the side nobody runs into it, whoever walks past. */
export const CLEAR = 2.1;
/** From the nose to the end of the tail. */
export const LONG = [-5.2, 9.4] as const;
