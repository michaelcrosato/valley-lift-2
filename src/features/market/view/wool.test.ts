import { describe, expect, it } from 'vitest';
import { vec3, type Vec3 } from '#kernel/index.ts';
import { KNOT, PIECE, PIECES, screenAt, washAt, Wool } from './wool.ts';

const DOWN = vec3(0, -1, 0);

/** Where its loose end is, seen from the knot, on average over a second after it has had time to settle. */
const points = (air: Vec3, down = DOWN): Vec3 => {
  const wool = new Wool();
  const sum = vec3();
  for (let i = 0; i < 240; i++) {
    wool.frame(1 / 60, air, down);
    for (const p of wool.points) {
      expect(p.z, 'it went through the glass').toBeLessThanOrEqual(screenAt(p.x, p.y) + 1e-6);
      expect(Math.hypot(p.x, p.y, p.z)).toBeLessThan(5);
    }
    if (i < 120) continue;
    const end = wool.points.at(-1)!;
    sum.x += (end.x - KNOT.x) / 120;
    sum.y += (end.y - KNOT.y) / 120;
    sum.z += (end.z - screenAt(KNOT.x, KNOT.y)) / 120;
  }
  return sum;
};
const LONG = PIECE * PIECES;

describe('the blue wool', () => {
  it('points straight back over the windscreen in clean flight', () => {
    for (const speed of [18, 32, 48]) {
      const end = points(vec3(0, 0, speed));
      expect(end.z).toBeGreaterThan(LONG * 0.6);
      expect(end.y).toBeGreaterThan(LONG * 0.25);
      expect(Math.abs(end.x)).toBeLessThan(LONG * 0.16);
    }
  });

  it('leans over to the side on which it is flown badly', () => {
    const right = points(vec3(9, 0, 28));
    const left = points(vec3(-9, 0, 28));
    expect(right.x).toBeGreaterThan(LONG * 0.2);
    expect(left.x).toBeLessThan(-LONG * 0.2);
    // And the more, the worse.
    expect(points(vec3(18, 0, 28)).x).toBeGreaterThan(right.x + 0.02);
  });

  it('hangs down the nose on the ground, and in a hover, where it knows nothing', () => {
    expect(points(vec3()).y).toBeLessThan(-LONG * 0.5);
    expect(points(vec3(0, -washAt(1, 0), 0)).y).toBeLessThan(-LONG * 0.5);
    expect(washAt(1, 30)).toBe(0);
    expect(washAt(0, 0)).toBe(0);
  });

  it('is the same piece of wool all the time', () => {
    const wool = new Wool();
    for (let i = 0; i < 300; i++) wool.frame(1 / 60, vec3(Math.sin(i / 9) * 20, 0, 40), DOWN);
    for (let i = 1; i <= PIECES; i++) {
      const [a, b] = [wool.points[i - 1]!, wool.points[i]!];
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(PIECE * 1.6);
    }
  });
});
