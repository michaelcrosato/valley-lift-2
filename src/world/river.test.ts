import { describe, expect, it } from 'vitest';
import { Rng } from '#kernel/index.ts';
import { WORLD_SIZE } from './layout.ts';
import { nearestRiver, RIVER_LINE, waterLevel } from './river.ts';

describe('the nearest point of the river', () => {
  it('is the nearest of all, anywhere on the map and beyond it', () => {
    const rng = new Rng(7);
    const edge = WORLD_SIZE * 0.55;
    for (let n = 0; n < 6000; n++) {
      // Every other one lies near the water, where it matters.
      const p = rng.pick(RIVER_LINE);
      const [x, z] =
        n % 2 === 0
          ? [rng.range(-edge, edge), rng.range(-edge, edge)]
          : [p.x + rng.range(-90, 90), p.z + rng.range(-90, 90)];
      const least = RIVER_LINE.reduce((d, q) => Math.min(d, Math.hypot(q.x - x, q.z - z)), Infinity);
      const { distance } = nearestRiver(x, z);
      expect(distance).toBeLessThanOrEqual(least + 1e-9);
      // It may lie between two of its points, which are some twelve metres apart.
      expect(distance).toBeGreaterThan(least - 6.5);
      // Deep enough under it there is water, as far as it reaches.
      const { sample } = nearestRiver(x, z);
      expect(waterLevel(x, z, -100)).toBe(distance < sample.half + 14 ? sample.level : undefined);
    }
  });
});
