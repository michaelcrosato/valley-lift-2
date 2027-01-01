import { TAU } from '#kernel/index.ts';
import { hiss, RATE, samples, type Samples } from './dsp.ts';

/**
 * Bubbles: each one a tiny note that rises as it closes. Thousands of them are what a stream is made of. So `many` a
 * second, between `low` and `high` hertz, in a loop without a seam.
 */
export const bubbles = (seconds: number, many: number, low: number, high: number, seed: number): Samples => {
  const x = samples(seconds);
  const next = hiss(seed);
  for (let k = 0; k < seconds * many; k++) {
    const hertz = low * (high / low) ** (0.5 + 0.5 * next());
    const n = Math.round((0.01 + 0.03 * Math.abs(next())) * RATE);
    const at = Math.floor((0.5 + 0.5 * next()) * (x.length - 1));
    const gain = 0.2 + 0.8 * next() ** 2;
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      phase += (hertz * (1 + 0.35 * t)) / RATE;
      x[(at + i) % x.length]! += gain * Math.min(1, t * 12) * Math.exp(-4 * t) * Math.sin(TAU * phase);
    }
  }
  return x;
};

/** Air that is caught under something and gets away again. Its note rises as the bubble closes. */
export const blub = (hertz: number, dies: number): Samples => {
  const x = samples(dies * 7);
  let turn = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    turn += (hertz * (1 + (1.1 * t) / dies / 7)) / RATE;
    x[i] = Math.sin(TAU * turn) * Math.exp(-t / dies) * Math.min(1, t / 0.004);
  }
  return x;
};
