import { describe, expect, it } from 'vitest';
import { toSite } from '#world/site.ts';
import { roofed, runsOff, underEave } from './audio/eaves.ts';

describe('water off the roofs of Sorrel', () => {
  it('comes down beside a house, on the side where you are', () => {
    expect(roofed.length).toBeGreaterThan(12);
    for (const house of roofed) {
      const [w = 0, , l = 0] = house.size;
      for (const to of [
        { x: 0, z: 0 },
        { x: -60, z: 40 },
        { x: 60, z: 70 },
      ]) {
        const at = toSite(house, ...(Object.values(underEave(house, to)) as [number, number]));
        const me = toSite(house, to.x, to.z);
        expect(Math.abs(at.x)).toBeCloseTo(w / 2 + 0.6);
        expect(Math.abs(at.z)).toBeLessThanOrEqual(l / 2 + 1e-9);
        expect(at.x * me.x).toBeGreaterThan(0);
      }
    }
  });

  it('runs in the rain, and for a good while after', () => {
    expect(runsOff(0, 0)).toBe(0);
    expect(runsOff(0, 0.2)).toBe(0);
    expect(runsOff(0, 0.8)).toBeGreaterThan(0.2);
    expect(runsOff(0.9, 1)).toBeGreaterThan(runsOff(0.3, 1));
    expect(runsOff(1, 1)).toBeCloseTo(1);
  });
});
