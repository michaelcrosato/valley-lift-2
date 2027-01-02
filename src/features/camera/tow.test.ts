import { describe, expect, it } from 'vitest';
import { Tow } from './tow.ts';

/** Follows something with this speed for a while, and says how far behind the camera was at each frame. */
const follow = (
  tow: Tow,
  seconds: number,
  speed: (t: number) => number,
  fps = 60,
  axis: 'x' | 'y' = 'x',
): number[] => {
  const p = { x: 0, y: 0, z: 0 };
  const v = { x: 0, y: 0, z: 0 };
  v[axis] = speed(0);
  tow.reset(p, v);
  const seen: number[] = [];
  for (let i = 1; i <= seconds * fps; i++) {
    v[axis] = speed(i / fps);
    p[axis] += v[axis] / fps;
    tow.step(p, v, 1 / fps);
    seen.push(tow.lag[axis]);
  }
  return seen;
};

describe('the line between helicopter and camera', () => {
  it('is as long as it should be while nothing changes, at any speed', () => {
    for (const v of [0, 12, 60])
      expect(Math.max(...follow(new Tow(), 4, () => v).map(Math.abs))).toBeLessThan(1e-6);
  });

  it('lets it pull away, and catches up once it stops gaining speed', () => {
    const seen = follow(new Tow(), 9, (t) => 5 * Math.min(t, 5));
    const most = Math.max(...seen);
    // Something a player sees: most of a metre, at fifteen metres. Not so much that it leaves the picture.
    expect(most).toBeGreaterThan(0.7);
    expect(most).toBeLessThan(1.3);
    expect(Math.abs(seen.at(-1)!)).toBeLessThan(0.02);
    // And without swinging past.
    expect(Math.min(...seen)).toBeGreaterThan(-0.12);
  });

  it('dips after a touchdown and comes back', () => {
    const seen = follow(new Tow(), 3, (t) => (t < 0.5 ? -1.4 : 0), 60, 'y');
    expect(Math.max(...seen)).toBeGreaterThan(0.08);
    expect(Math.max(...seen)).toBeLessThan(0.35);
    expect(Math.abs(seen.at(-1)!)).toBeLessThan(0.02);
  });

  it('gives the same at 30 frames a second as at 144', () => {
    const speed = (t: number): number => 6 * Math.sin(t * 1.3);
    const slow = follow(new Tow(), 5, speed, 30);
    const fast = follow(new Tow(), 5, speed, 144);
    expect(slow.at(-1)!).toBeCloseTo(fast.at(-1)!, 1);
  });

  it('never lets go, whatever happens to the helicopter', () => {
    const seen = follow(new Tow(), 4, (t) => (t < 1 ? 60 : -20));
    expect(Math.max(...seen.map(Math.abs))).toBeLessThanOrEqual(3);
  });

  it('starts again when the helicopter is put somewhere else', () => {
    const tow = new Tow();
    tow.reset({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
    tow.step({ x: 900, y: 40, z: -300 }, { x: 0, y: 0, z: 0 }, 1 / 60);
    expect(tow.lag).toEqual({ x: 0, y: 0, z: 0 });
  });
});
