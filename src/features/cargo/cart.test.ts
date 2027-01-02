import { describe, expect, it } from 'vitest';
import { headingToQuat, vec3 } from '#kernel/index.ts';
import type { Cabin } from '#features/flight/api.ts';
import type { BodyData } from '#features/physics/api.ts';
import { along, drive, roundTo, type Stop } from './cart.ts';

const cabin: Cabin = {
  floor: -0.9,
  door: { x: 2, z: -0.45 },
  step: { x: 1.8, z: -1.3 },
  slots: [vec3()],
  seats: [],
  pilot: vec3(),
};
const body = (heading: number): BodyData =>
  ({ p: vec3(100, 5, 50), q: headingToQuat(heading) }) as unknown as BodyData;
const pile: Stop = { x: 112, z: 44, heading: 0.4 };
const headings = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);
const TICK = 1 / 120;

describe('the hand cart', () => {
  it.each(headings)('comes to the nearer door and never jumps, helicopter facing %f', (heading) => {
    const round = roundTo(pile, body(heading), cabin);
    const far = (s: Stop): number => Math.hypot(s.x - 100, s.z - 50);
    expect(far(round.door)).toBeCloseTo(Math.hypot(cabin.door.x, cabin.door.z), 5);
    // The other door is this one seen in a mirror along the cabin.
    const [fx, fz] = [Math.sin(heading), -Math.cos(heading)];
    const [dx, dz] = [round.door.x - 100, round.door.z - 50];
    const ahead = dx * fx + dz * fz;
    const other = { x: 100 + 2 * ahead * fx - dx, z: 50 + 2 * ahead * fz - dz };
    const toPile = (s: { x: number; z: number }): number => Math.hypot(s.x - pile.x, s.z - pile.z);
    expect(toPile(round.door)).toBeLessThanOrEqual(toPile(other) + 1e-6);
    let last = along(round, 0);
    for (let u = 0.01; u <= 2; u += 0.01) {
      const at = along(round, u);
      expect(Math.hypot(at.x - last.x, at.z - last.z)).toBeLessThan(0.45);
      last = at;
    }
    // Round and back to where it began.
    expect(Math.hypot(last.x - pile.x, last.z - pile.z)).toBeLessThan(0.5);
  });

  it.each([
    ['pile', 0, 'door', 1],
    ['door', 1, 'pile', 0],
    ['way out, turned back early', 0.3, 'pile', 0],
    ['way out, turned back late', 0.8, 'pile', 0],
    ['way home, wanted again', 1.4, 'door', 1],
  ] as const)('is driven from the %s and stops where it should', (_, from, to, end) => {
    const round = roundTo(pile, body(1), cabin);
    const cart = { round, u: from, u0: from, v: 0 };
    let last = along(round, from);
    let seconds = 0;
    let fastest = 0;
    while (!drive(cart, to, 2.4, TICK)) {
      const at = along(round, cart.u);
      const speed = Math.hypot(at.x - last.x, at.z - last.z) / TICK;
      // From a stand to a trot and back, never by a jerk.
      expect(speed).toBeLessThan(2.9);
      fastest = Math.max(fastest, speed);
      last = at;
      seconds += TICK;
      expect(seconds).toBeLessThan(30);
    }
    expect(cart).toMatchObject({ u: end, v: 0 });
    expect(fastest).toBeGreaterThan(1.8);
    // And it stays there.
    expect(drive(cart, to, 2.4, TICK)).toBe(true);
    expect(cart.u).toBe(end);
  });
});
