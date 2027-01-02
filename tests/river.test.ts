/** The Curlew runs through the whole valley, and what lies beside it can be reached. If one of these fails after a change to
 * a site.json or to the map, run "npm run assets -- terrain". */
import { beforeAll, describe, expect, it } from 'vitest';
import { WORLD_SIZE } from '#world/layout.ts';
import { midstream, nearestRiver, RIVER_LINE, streamAt, type RiverSample } from '#world/river.ts';
import { fromSite, type Site } from '#world/site.ts';
import { GRAVEL, loadTerrain, type Terrain } from '#world/terrain.ts';
import ferry from '#features/ferry/site.json' with { type: 'json' };
import { diskAsset } from './support/headless.ts';

const site: Site = ferry;
let land: Terrain;
beforeAll(async () => {
  land = await loadTerrain(diskAsset);
});

/** How high the land is above the water, so many metres to the left of whoever goes down the river. */
const above = (p: RiverSample, out: number): number =>
  land.height(p.x + p.dz * out, p.z - p.dx * out) - p.level;
const inside = RIVER_LINE.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < WORLD_SIZE / 2 - 40);

describe('the river', () => {
  it('has water in it all the way, and banks on both sides', () => {
    for (const p of inside) {
      const where = `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`;
      for (const out of [-0.5, 0, 0.5]) expect(above(p, out * p.half), where).toBeLessThan(-0.4);
      for (const side of [-1, 1]) expect(above(p, side * (p.half + 40)), where).toBeGreaterThan(0.1);
    }
  });

  it('lays down gravel inside its bends and cuts into the bank outside', () => {
    const { sample } = nearestRiver(752, -512);
    for (const out of [20, 24, 28]) {
      expect(above(sample, -out)).toBeGreaterThan(0.05);
      expect(above(sample, -out)).toBeLessThan(1);
      expect(land.mask(GRAVEL, sample.x - sample.dz * out, sample.z + sample.dx * out)).toBeGreaterThan(0.7);
    }
    expect(above(sample, 24)).toBeGreaterThan(3);
  });

  it('is at the same height a step further on', () => {
    let last = nearestRiver(-700, 200).sample.level;
    for (let k = 1; k <= 400; k++) {
      const { level } = nearestRiver(-700 + k * 4, 200 - k * 3).sample;
      if (nearestRiver(-700 + k * 4, 200 - k * 3).distance < 20)
        expect(Math.abs(level - last)).toBeLessThan(0.4);
      last = level;
    }
    // Right between two samples, it is half of each.
    const [a, b] = [RIVER_LINE[200]!, RIVER_LINE[201]!];
    const { sample, distance } = nearestRiver((a.x + b.x) / 2, (a.z + b.z) / 2);
    expect(sample.level).toBeCloseTo((a.level + b.level) / 2, 3);
    expect(distance).toBeLessThan(0.01);
  });

  it('runs fastest in the middle, and faster where it is narrow', () => {
    const wide = { half: 17 };
    expect(streamAt(wide, 0)).toBeCloseTo(midstream(17));
    expect(streamAt(wide, 17)).toBeLessThan(streamAt(wide, 0) * 0.5);
    expect(midstream(11)).toBeGreaterThan(midstream(17) * 1.4);
  });
});

describe('the landings of the ferry', () => {
  it.each((site.slips ?? []).map(({ points }, i) => [i, points] as const))(
    'lead down to the water gently: %i',
    (_, points) => {
      const [top, foot] = points.map(([x, z]) => fromSite(site, x!, z!));
      const { level } = nearestRiver(foot!.x, foot!.z).sample;
      const long = Math.hypot(top!.x - foot!.x, top!.z - foot!.z);
      let last = land.height(foot!.x, foot!.z) - level;
      // It goes on under the water, no deeper than a wheel stands.
      expect(last).toBeLessThan(-0.2);
      expect(last).toBeGreaterThan(-0.7);
      for (let d = 2; d <= long; d += 2) {
        const k = d / long;
        const high = land.height(foot!.x + (top!.x - foot!.x) * k, foot!.z + (top!.z - foot!.z) * k) - level;
        // Two carts have gone up steeper ones. A third has not.
        expect(high - last).toBeLessThan(0.6);
        expect(high - last).toBeGreaterThan(-0.1);
        last = high;
      }
      expect(last).toBeGreaterThan(2);
    },
  );
});
