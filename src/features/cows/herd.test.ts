/** What cows do all day, as somebody would see it who sat on the fence. */
import { describe, expect, it } from 'vitest';
import { arrives, live, settled, type Beast, type Din, type Meadow } from './herd.ts';

const MEADOW: Meadow = { x: 100, z: -50, r: 15, posts: [{ x: 104, z: -44, r: 2 }], rest: 0.1 };
const herd = (m: Meadow): Beast[] => [0, 1, 2, 3, 4].map((i) => settled(i, m, 0));
const watch = (
  cows: readonly Beast[],
  m: Meadow,
  seconds: number,
  din?: Din,
  each?: (time: number) => void,
  from = 0,
): void => {
  for (let i = 1; i <= seconds * 10; i++) {
    live(cows, m, 0.1, from + i / 10, din);
    each?.(from + i / 10);
  }
};
const off = (b: { x: number; z: number }, to: { x: number; z: number }): number =>
  Math.hypot(b.x - to.x, b.z - to.z);

describe('cows on a meadow', () => {
  it('eat most of the day, and stay on it, apart from one another and from what stands there', () => {
    const cows = herd(MEADOW);
    let eats = 0;
    let [out, near, post] = [0, Infinity, Infinity];
    watch(cows, MEADOW, 1500, undefined, () => {
      for (const b of cows) {
        if (b.head < 0.2 && b.lies === 0) eats += 0.1;
        out = Math.max(out, off(b, MEADOW));
        post = Math.min(post, off(b, MEADOW.posts[0]!));
        for (const o of cows) if (o !== b) near = Math.min(near, off(o, b));
      }
    });
    expect(eats / (1500 * 5)).toBeGreaterThan(0.45);
    expect(out).toBeLessThan(MEADOW.r + 5);
    expect(near).toBeGreaterThan(1.9);
    expect(post).toBeGreaterThan(1.7);
  });

  it('lie down at night, and nobody glides along lying', () => {
    const night = { ...MEADOW, rest: 0.95 };
    const cows = herd(MEADOW);
    watch(cows, night, 400, undefined, () => {
      for (const b of cows) if (b.lies > 0.5) expect(b.speed).toBeLessThan(0.3);
    });
    expect(cows.filter((b) => b.lies === 1).length).toBeGreaterThanOrEqual(4);
  });

  it('look at a helicopter, and go away from it without a run', () => {
    const cows = herd(MEADOW);
    const high = { x: 100, z: -50, high: 80 };
    watch(cows, MEADOW, 12, high);
    expect(cows.filter((b) => b.head > 0.9).length).toBeGreaterThanOrEqual(3);
    const low = { x: 100, z: -50, high: 3 };
    let fast = 0;
    watch(cows, MEADOW, 25, low, () => {
      fast = Math.max(fast, ...cows.map((b) => b.speed));
    });
    for (const b of cows) expect(off(b, low)).toBeGreaterThan(8);
    expect(fast).toBeGreaterThan(1);
    expect(fast).toBeLessThan(2.2);
  });

  it('go round by the gate when somebody has set them down on the wrong side', () => {
    const b = arrives(3, 140, -50, 0, 0);
    b.round.push({ x: 130, z: -25 }, { x: 110, z: -25 });
    const seen: [number, number][] = [];
    watch([b], MEADOW, 120, undefined, () => seen.push([b.x, b.z]));
    for (const [x, z] of [
      [130, -25],
      [110, -25],
    ] as const)
      expect(Math.min(...seen.map(([sx, sz]) => Math.hypot(sx - x, sz - z)))).toBeLessThan(1.2);
    expect(off(b, MEADOW)).toBeLessThan(MEADOW.r + 1);
  });
});
