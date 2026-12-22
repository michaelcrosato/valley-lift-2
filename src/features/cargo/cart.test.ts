import { describe, expect, it } from 'vitest';
import { headingToQuat, vec3 } from '#kernel/index.ts';
import type { BodyData } from '#features/physics/api.ts';
import { along, roundTo, step, trip, type Stop } from './cart.ts';

const cabin = { door: { x: 2, z: -0.45 }, slots: [vec3()] };
const body = (heading: number): BodyData =>
  ({ p: vec3(100, 5, 50), q: headingToQuat(heading) }) as unknown as BodyData;
const pile: Stop = { x: 112, z: 44, heading: 0.4 };
const headings = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);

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

  it('takes a few seconds for each crate, longer when it has to be fetched', () => {
    const round = roundTo(pile, body(1), cabin);
    const first = trip(round, 'in', false).seconds;
    const next = trip(round, 'in', true).seconds;
    expect(first).toBeGreaterThan(3);
    expect(next).toBeGreaterThan(first);
    expect(next).toBeLessThan(16);
  });

  it('goes through its steps in order', () => {
    const round = roundTo(pile, body(1), cabin);
    const seen: string[] = [];
    for (let p = 0; p <= 1; p += 0.005) {
      const { leg, part } = step(round, 'out', true, p);
      expect(part).toBeGreaterThanOrEqual(0);
      expect(part).toBeLessThanOrEqual(1);
      if (seen.at(-1) !== leg) seen.push(leg);
    }
    expect(seen).toEqual(['fetch', 'lift', 'carry', 'set']);
  });
});
