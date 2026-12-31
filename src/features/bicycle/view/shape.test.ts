import { describe, expect, it } from 'vitest';
import type { Shape } from './mesh.ts';
import { BELL, HINGE, HUBS, shapes, WHEEL } from './shape.ts';

const all = shapes();
const sizes = ({ position }: Shape): { readonly low: number[]; readonly high: number[] } => {
  const of = (k: number): number[] => Array.from(position).filter((_, i) => i % 3 === k);
  return { low: [0, 1, 2].map((k) => Math.min(...of(k))), high: [0, 1, 2].map((k) => Math.max(...of(k))) };
};

describe('the shape of a bicycle', () => {
  it.each(Object.entries(all))('has nothing odd in it: %s', (_, s) => {
    const n = s.position.length / 3;
    expect([s.normal.length, s.uv.length, s.color.length, s.surf.length]).toEqual([
      n * 3,
      n * 2,
      n * 4,
      n * 4,
    ]);
    expect(Math.max(...s.index)).toBe(n - 1);
    for (const list of [s.position, s.normal, s.uv, s.color, s.surf])
      expect(Array.from(list).every((v) => Number.isFinite(v))).toBe(true);
    for (let i = 0; i < n; i++) expect(Math.hypot(...s.normal.slice(i * 3, i * 3 + 3))).toBeCloseTo(1, 3);
  });

  it.each(Object.entries(all))('is seen from outside: %s', (_, s) => {
    let [right, wrong] = [0, 0];
    for (let i = 0; i < s.index.length; i += 3) {
      const corner = (k: number): number[] => {
        const at = s.index[i + k]! * 3;
        return Array.from(s.position.slice(at, at + 3));
      };
      const [a, b, c] = [corner(0), corner(1), corner(2)];
      const [u, v] = [b.map((x, k) => x - a[k]!), c.map((x, k) => x - a[k]!)];
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      if (Math.hypot(...n) < 1e-9) continue;
      const to = [0, 1, 2].map((k) =>
        [0, 1, 2].reduce((sum, m) => sum + s.normal[s.index[i + m]! * 3 + k]!, 0),
      );
      if (n.reduce((sum, x, k) => sum + x * to[k]!, 0) >= 0) right++;
      else wrong++;
    }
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
