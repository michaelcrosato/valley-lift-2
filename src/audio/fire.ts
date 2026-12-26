import { burst, filter, hiss, level, mix as add, whiteNoise, type Samples } from './dsp.ts';

/** Dry wood that burns in the open: a breath of air, and snaps, most of them small. */
export const crackle = (seconds: number, seed: number): Samples => {
  const x = level(filter(filter(whiteNoise(seconds, seed), 'low', 420, 0.5), 'high', 90), 0.02);
  const next = hiss(seed + 7);
  const snaps = [0, 1, 2].map((k) =>
    burst(0.03, seed + 15 + k, { from: 900 + 700 * k, to: 7000, dies: 0.0016 + 0.001 * k, rise: 0.0003 }),
  );
  for (let k = 0; k < seconds * 13; k++)
    add(
      x,
      snaps[k % 3]!,
      0.06 + 0.5 * Math.abs(next()) ** 4,
      Math.floor((0.5 + 0.5 * next()) * (x.length - 1)),
      true,
    );
  return level(x, 0.05);
};
