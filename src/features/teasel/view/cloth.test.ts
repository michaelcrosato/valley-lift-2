import { describe, expect, it } from 'vitest';
import { faults, sides } from '../../../../tests/support/shapes.ts';
import { frames, RAILS, strips, type Length } from '../layout.ts';
import { frameShape, laid, stretched, type Hill } from './cloth.ts';

/** A slope with a bump in it. */
const hill: Hill = (x, z) => -0.12 * z + 0.05 * x + 0.3 * Math.sin(x / 7);
const all = {
  frames: frameShape(frames, hill),
  stretched: stretched(frames, hill),
  laid: laid(strips, hill),
};
/** How high every corner of it is above the ground. */
const above = ({ position }: (typeof all)['laid']): number[] =>
  Array.from({ length: position.length / 3 }, (_, i) => {
    const [x, y, z] = position.slice(i * 3, i * 3 + 3) as unknown as [number, number, number];
    return y - hill(x, z);
  });

describe('the cloth on the hill', () => {
  it.each(Object.entries(all))('has nothing odd in it, and is seen from outside: %s', (_, s) => {
    expect(faults(s)).toEqual([]);
    const { right, wrong } = sides(s);
    expect(right).toBeGreaterThan(300);
    expect(wrong).toBe(0);
  });

  it('hangs between the bars of its frames, clear of the grass, and follows the hill', () => {
    const up = above(all.stretched);
    expect(Math.min(...up)).toBeGreaterThan(RAILS.low - 0.15);
    expect(Math.max(...up)).toBeLessThan(RAILS.high + 0.15);
  });

  it('lies on the grass and not in it, with a stone on every corner', () => {
    const up = above(all.laid);
    expect(up.filter((y) => y < -0.01 || y > 0.25)).toEqual([]);
    // From above it is as big as what they have woven.
    const { position, index } = all.laid;
    let area = 0;
    for (let i = 0; i < index.length; i += 3) {
      const p = (k: number): readonly [number, number] => [
        position[index[i + k]! * 3]!,
        position[index[i + k]! * 3 + 2]!,
      ];
      const [a, b, c] = [p(0), p(1), p(2)];
      area += Math.max(0, ((c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1])) / 2);
    }
    const woven = strips.reduce((sum, s) => sum + s.long * 1.44, 0);
    expect(area / woven).toBeGreaterThan(0.98);
    expect(area / woven).toBeLessThan(1.05);
  });

  it('is laid out so that one can walk between, and nothing lies in anything else', () => {
    const ends = (l: Length): (readonly [number, number])[] => {
      const a = (l.turn * Math.PI) / 180;
      return [-0.5, -0.25, 0, 0.25, 0.5].map((k) => [
        l.x + k * l.long * Math.sin(a),
        l.z - k * l.long * Math.cos(a),
      ]);
    };
    const lengths = [...frames, ...strips];
    for (const [i, one] of lengths.entries())
      for (const other of lengths.slice(i + 1))
        for (const [ax, az] of ends(one))
          for (const [bx, bz] of ends(other)) expect(Math.hypot(ax - bx, az - bz)).toBeGreaterThan(1.9);
  });
});
