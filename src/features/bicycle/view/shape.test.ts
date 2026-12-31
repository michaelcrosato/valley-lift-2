import { describe, expect, it } from 'vitest';
import type { Shape } from '#view/mould.ts';
import { faults, sides } from '../../../../tests/support/shapes.ts';
import { BELL, HINGE, HUBS, shapes, WHEEL } from './shape.ts';

const all = shapes();
const sizes = ({ position }: Shape): { readonly low: number[]; readonly high: number[] } => {
  const of = (k: number): number[] => Array.from(position).filter((_, i) => i % 3 === k);
  return { low: [0, 1, 2].map((k) => Math.min(...of(k))), high: [0, 1, 2].map((k) => Math.max(...of(k))) };
};

describe('the shape of a bicycle', () => {
  it.each(Object.entries(all))('has nothing odd in it, and is seen from outside: %s', (_, s) => {
    expect(faults(s)).toEqual([]);
    const { right, wrong } = sides(s);
    expect(right).toBeGreaterThan(20);
    expect(wrong).toBe(0);
  });

  it('stands on two wheels and its stand, and reaches as high as a hand', () => {
    for (const wheel of [all.front, all.back]) {
      const { low, high } = sizes(wheel);
      expect(low[1]).toBeCloseTo(-WHEEL, 2);
      expect(high[1]).toBeCloseTo(WHEEL, 2);
    }
    // Leaning on it, its foot is on the ground too.
    const foot = Array.from({ length: all.stand.position.length / 3 }, (_, i) => {
      const [x, y] = [all.stand.position[i * 3]! + HINGE[0], all.stand.position[i * 3 + 1]! + HINGE[1]];
      return x * Math.sin(0.07) + y * Math.cos(0.07);
    });
    expect(Math.min(...foot)).toBeGreaterThan(-0.02);
    expect(Math.min(...foot)).toBeLessThan(0.02);
    expect(sizes(all.bar).high[1]).toBeCloseTo(BELL[1], 1);
    expect(sizes(all.frame).low[1]).toBeGreaterThan(0.1);
  });

  it('has wheels that touch neither the frame nor the mudguards', () => {
    for (const [name, hub] of [
      ['frame', HUBS.back],
      ['fork', HUBS.front],
    ] as const) {
      const { position } = all[name];
      for (let i = 0; i < position.length; i += 3) {
        const far = Math.hypot(position[i + 1]! - hub[1], position[i + 2]! - hub[2]);
        if (Math.abs(position[i]!) < 0.018 && far > 0.05)
          expect(Math.abs(far - WHEEL + 0.018)).toBeGreaterThan(0.018);
      }
    }
  });
});
