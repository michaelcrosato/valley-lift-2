import { describe, expect, it } from 'vitest';
import { filter, loudest, RATE, strength, type Samples } from '#audio/dsp.ts';
import { flap, pant, tick, whine, woof } from './woof.ts';

const share = (x: Samples, kind: 'low' | 'high', hertz: number): number =>
  strength(filter(Float32Array.from(x), kind, hertz, 0.707, false)) / strength(x);
/** How loud it is every 10 ms. */
const steps = (x: Samples): number[] => {
  const n = Math.round(0.01 * RATE);
  return Array.from({ length: Math.floor(x.length / n) }, (_, i) => strength(x.slice(i * n, (i + 1) * n)));
};

describe('what a dog sounds like', () => {
  const bark = woof({ seconds: 0.19, top: 520, hoarse: 0.6, seed: 1 });

  it('barks all at once, and is done with it', () => {
    const loud = steps(bark);
    const most = Math.max(...loud);
    expect(loud.indexOf(most)).toBeLessThan(10);
    expect(loud.at(-1)).toBeLessThan(0.05 * most);
    // It carries: most of it is where an ear hears best.
    expect(share(bark, 'high', 400)).toBeGreaterThan(0.7);
    expect(share(bark, 'high', 5000)).toBeLessThan(0.25);
  });

  it('whines high and thin, and pants without a voice', () => {
    expect(share(whine(0.6, 2), 'low', 500)).toBeLessThan(0.25);
    const breath = pant(4, 3);
    expect(share(breath, 'high', 400)).toBeGreaterThan(0.85);
    const loud = steps(breath);
    let tops = 0;
    for (let i = 3; i < loud.length - 3; i++) if (loud[i] === Math.max(...loud.slice(i - 3, i + 4))) tops++;
    expect(tops).toBeGreaterThanOrEqual(6);
    expect(tops).toBeLessThanOrEqual(10);
  });

  it('is never so loud that it breaks', () => {
    for (const x of [bark, whine(0.6, 2), pant(4, 3), flap(1.4, 4), tick(5)])
      expect(loudest(x)).toBeLessThan(0.85);
  });
});
