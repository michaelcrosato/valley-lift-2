/** Which fields have sheep on them, and that they are fields a sheep could stand in. */
import { beforeAll, describe, expect, it } from 'vitest';
import { diskAsset } from '../../tests/support/headless.ts';
import { foldsOf, inFold, type Fold } from './flocks.ts';
import { war } from './front.ts';
import { fromPlots, PASTURE, plotAt } from './plots.ts';
import { waterLevel } from './river.ts';
import { loadTerrain, type Terrain } from './terrain.ts';

const HOMES = [
  { x: 640, z: -620 },
  { x: -930, z: 830 },
];
let land: Terrain;
let folds: readonly Fold[];
/** Spots all over their land, from one corner to the other. */
const spots = (f: Fold): { x: number; z: number }[] =>
  Array.from({ length: 49 }, (_, i) =>
    fromPlots(f.u0 + ((f.u1 - f.u0) * (i % 7)) / 6, f.v0 + ((f.v1 - f.v0) * Math.floor(i / 7)) / 6),
  );
beforeAll(async () => {
  land = await loadTerrain(diskAsset);
  folds = foldsOf(land, HOMES);
});

describe('flocks', () => {
  it('are all over the valley, a dozen or two sheep in each, and each has a number of its own', () => {
    expect(folds.length).toBeGreaterThan(40);
    expect(folds.length).toBeLessThan(140);
    expect(new Set(folds.map((f) => f.id)).size).toBe(folds.length);
    for (const f of folds) {
      expect(f.count).toBeGreaterThanOrEqual(9);
      expect(f.count).toBeLessThanOrEqual(24);
    }
  });

  it('stand on grass, on dry land, far from the guns and from where people live', () => {
    for (const f of folds) {
      const { id } = plotAt(f.x, f.z);
      for (const { x, z } of spots(f)) {
        // One field, so there is no wall across it.
        expect(plotAt(x, z).id).toEqual(id);
        expect(plotAt(x, z).use).toBe(PASTURE);
        expect(war(x, z)).toBeLessThan(0.05);
        expect(waterLevel(x, z, land.height(x, z))).toBeUndefined();
        for (const h of HOMES) expect(Math.hypot(h.x - x, h.z - z)).toBeGreaterThan(80);
      }
    }
  });

  it('are held in by the border of the field and left alone inside it', () => {
    for (const f of folds) {
      const inside = inFold(f, f.x, f.z);
      expect(Math.hypot(inside.x - f.x, inside.z - f.z)).toBeLessThan(1e-9);
      const out = inFold(f, f.x + 900, f.z - 400);
      expect(plotAt(out.x, out.z).id).toEqual(plotAt(f.x, f.z).id);
    }
  });
});
