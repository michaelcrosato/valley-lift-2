import { describe, expect, it } from 'vitest';
import { fromSite, toSite } from '#world/site.ts';
import { spots } from './layout.ts';
import { dripsAt, roofed, runsOff, stringsOf, underEave } from './roofs.ts';

describe('water off the roofs of Sorrel', () => {
  it('comes down beside a house, on the side where you are', () => {
    expect(roofed.length).toBeGreaterThan(12);
    for (const house of roofed) {
      for (const to of [
        { x: 0, z: 0 },
        { x: -60, z: 40 },
        { x: 60, z: 70 },
      ]) {
        const at = toSite(house, ...(Object.values(underEave(house, to)) as [number, number]));
        const me = toSite(house, to.x, to.z);
        expect(Math.abs(at.x)).toBeCloseTo(house.reach);
        expect(Math.abs(at.z)).toBeLessThanOrEqual(house.half + 1e-9);
        expect(at.x * me.x).toBeGreaterThan(0);
      }
    }
  });

  it('falls from the edge of the slates, higher than a man and lower than the ridge', () => {
    for (const house of roofed) {
      expect(house.high).toBeGreaterThan(2.7);
      expect(house.high).toBeLessThan(5.6);
      for (const { side, along } of stringsOf(house)) {
        const lip = dripsAt(house, side, along);
        const own = toSite(house, lip.x, lip.z);
        expect(own.x * side).toBeCloseTo(house.reach + 0.03);
        expect(Math.abs(own.z)).toBeLessThan(house.half);
        expect(house.high - lip.y).toBeLessThan(0.1);
      }
    }
  });

  it('does not fall on whoever stands at the door of the shop or at the hatch of the bakery', () => {
    const lips = roofed.flatMap((house) =>
      stringsOf(house).map(({ side, along }) => dripsAt(house, side, along)),
    );
    expect(lips.length).toBeGreaterThan(900);
    const near = (at: { x: number; z: number }): number =>
      Math.min(...lips.map((p) => Math.hypot(p.x - at.x, p.z - at.z)));
    expect(near(spots['shop-in'].door)).toBeGreaterThan(1);
    expect(near(spots.counter)).toBeGreaterThan(1);
    // And elsewhere there is hardly a gap.
    const house = roofed.at(-1)!;
    expect(near(fromSite(house, house.reach, 1))).toBeLessThan(0.3);
  });

  it('runs in the rain, and for a good while after', () => {
    expect(runsOff(0, 0)).toBe(0);
    expect(runsOff(0, 0.2)).toBe(0);
    expect(runsOff(0, 0.8)).toBeGreaterThan(0.2);
    expect(runsOff(0.9, 1)).toBeGreaterThan(runsOff(0.3, 1));
    expect(runsOff(1, 1)).toBeCloseTo(1);
  });
});
