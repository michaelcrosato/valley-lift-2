import { hiss, mix, RATE, ring, type Samples } from './dsp.ts';

/** Small stones that give way: each of them clicks once, in a voice of its own. */
export const grains = (
  x: Samples,
  o: {
    readonly many: number;
    readonly seed: number;
    readonly from: number;
    readonly to: number;
    readonly loud: (t: number) => number;
    readonly circle?: boolean;
  },
): Samples => {
  const next = hiss(o.seed);
  for (let k = 0; k < o.many; k++) {
    const t = o.from + (o.to - o.from) * Math.abs(next());
    const stone = ring(0.012, [
      { hertz: 1400 + 5000 * next() ** 2, gain: 1, dies: 0.0012 + 0.0022 * Math.abs(next()) },
    ]);
    mix(x, stone, o.loud(t) * (0.14 + 0.86 * Math.abs(next()) ** 3), Math.round(t * RATE), o.circle);
  }
  return x;
};
