import { describe, expect, it } from 'vitest';
import { flapping, flaps } from './cloth.ts';
import { filter, RATE, strength } from './dsp.ts';

describe('canvas in the wind', () => {
  it('hangs still in a breeze, and beats harder and faster the more wind there is', () => {
    expect(flaps(1.5)[0]).toBe(0);
    let last = flaps(2);
    for (const speed of [4, 6, 8, 10]) {
      const now = flaps(speed);
      expect(now[0]).toBeGreaterThan(last[0]);
      expect(now[1]).toBeGreaterThan(last[1]);
      last = now;
    }
  });

  it('comes in single slaps, with a thump and a crack in each', () => {
    const x = flapping(985);
    const piece = Math.round(0.04 * RATE);
    const parts = Array.from({ length: Math.floor(x.length / piece) }, (_, i) =>
      strength(x.slice(i * piece, (i + 1) * piece)),
    ).sort((a, b) => a - b);
    // Quiet between them, for a third of the time at least.
    expect(parts.at(-6)!).toBeGreaterThan(5 * parts[Math.floor(parts.length / 3)]!);
    const part = (kind: 'low' | 'high', hertz: number): number =>
      strength(filter(Float32Array.from(x), kind, hertz)) / strength(x);
    expect(part('low', 250)).toBeGreaterThan(0.5);
    expect(part('high', 2000)).toBeGreaterThan(0.1);
  });
});
