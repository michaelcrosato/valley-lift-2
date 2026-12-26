/** Pieces of a rotor: they fly, they bounce, and in the end they lie on the ground. */
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LIES, tumble, type Loose } from './tumble.ts';

const thrown = (over: Partial<Loose> = {}): Loose => ({
  p: new Vector3(0, 12, 0),
  v: new Vector3(28, 6, -9),
  q: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.4),
  w: new Vector3(3, 14, -5),
  wide: 0.2,
  long: 1.1,
  falls: 18,
  still: 0,
  ...over,
});
/** Lets it fly until it lies still, and says how long that took. */
const settle = (b: Loose, dt: number, height: (x: number, z: number) => number): number => {
  for (let t = 0; t < 20; t += dt) {
    tumble(b, dt, height);
    if (b.still >= LIES) return t;
  }
  return Infinity;
};

describe('a loose piece', () => {
  it.each([1 / 144, 1 / 60, 1 / 20, 0.25])('comes to lie flat on the ground at %f s a picture', (dt) => {
    const b = thrown();
    const t = settle(b, dt, () => 0);
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(9);
    expect(b.p.y).toBeGreaterThan(-0.05);
    expect(b.p.y).toBeLessThan(0.3);
    // Its long side lies along the ground.
    expect(Math.abs(new Vector3(0, 0, 1).applyQuaternion(b.q).y)).toBeLessThan(0.12);
    // Thrown at 28 m/s it lands some way off, but the air has slowed it.
    expect(Math.hypot(b.p.x, b.p.z)).toBeGreaterThan(20);
    expect(Math.hypot(b.p.x, b.p.z)).toBeLessThan(90);
  });

  it('lies along a slope and does not sink into it', () => {
    const slope = (x: number, z: number): number => 0.3 * x - 0.1 * z;
    const b = thrown({ v: new Vector3(4, 2, 1) });
    b.p.set(3, 9, 2);
    expect(settle(b, 1 / 60, slope)).toBeLessThan(12);
    for (const side of [1, -1]) {
      const end = new Vector3(0, 0, side * b.long).applyQuaternion(b.q).add(b.p);
      expect(end.y - slope(end.x, end.z)).toBeGreaterThan(-0.12);
      expect(end.y - slope(end.x, end.z)).toBeLessThan(0.3);
    }
  });

  it('a light sheet floats down more slowly than a blade', () => {
    const speed = (falls: number): number => {
      const b = thrown({ falls, v: new Vector3(), w: new Vector3() });
      b.p.y = 400;
      for (let i = 0; i < 300; i++) tumble(b, 1 / 60, () => 0);
      return -b.v.y;
    };
    expect(speed(8)).toBeLessThan(8.2);
    expect(speed(18)).toBeGreaterThan(14);
  });
});
