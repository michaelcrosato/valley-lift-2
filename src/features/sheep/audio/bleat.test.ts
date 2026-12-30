import { describe, expect, it } from 'vitest';
import { filter, loudest, RATE, strength, type Samples } from '#audio/dsp.ts';
import { bite, bleat, clank, trample } from './bleat.ts';

const share = (x: Samples, kind: 'low' | 'high', hertz: number): number =>
  strength(filter(Float32Array.from(x), kind, hertz, 0.707, false)) / strength(x);
/** How loud it is every 20 ms. */
const steps = (x: Samples): number[] => {
  const n = Math.round(0.02 * RATE);
  return Array.from({ length: Math.floor(x.length / n) }, (_, i) => strength(x.slice(i * n, (i + 1) * n)));
};

describe('what sheep sound like', () => {
  const ewe = bleat({ seconds: 1, from: 170, to: 150, shakes: 9, hard: 0.8, long: 1, seed: 1 });
  const lamb = bleat({ seconds: 0.6, from: 340, to: 300, shakes: 12, hard: 0.6, long: 0.76, seed: 2 });

  it('begins with a closed mouth, and then shakes about nine times a second', () => {
    const loud = steps(ewe);
    const first = ewe.slice(0, Math.round(0.09 * RATE));
    const later = ewe.slice(Math.round(0.4 * RATE), Math.round(0.8 * RATE));
    expect(share(first, 'high', 1000)).toBeLessThan(0.6 * share(later, 'high', 1000));
    // Count how often it gets louder and then quieter while the mouth is open.
    let tops = 0;
    for (let i = 14; i < 46; i++) if (loud[i]! > loud[i - 1]! && loud[i]! >= loud[i + 1]!) tops++;
    expect(tops).toBeGreaterThanOrEqual(4);
    expect(tops).toBeLessThanOrEqual(8);
    expect(loud.at(-1)).toBeLessThan(0.02);
  });

  it('is higher from a lamb', () => {
    expect(share(lamb, 'low', 300)).toBeLessThan(0.7 * share(ewe, 'low', 300));
  });

  it('has a bite that is all hiss, a bell that dies away, and hooves that are all thud', () => {
    expect(share(bite(3), 'high', 1500)).toBeGreaterThan(0.85);
    const bell = steps(clank(4));
    expect(bell[0]).toBeGreaterThan(8 * bell[20]!);
    const hooves = trample(1, 5);
    expect(share(hooves, 'low', 400)).toBeGreaterThan(0.9);
    for (const x of [ewe, lamb, bite(3), clank(4), hooves]) expect(loudest(x)).toBeLessThan(0.75);
  });
});
