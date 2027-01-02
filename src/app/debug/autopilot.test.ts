/** The pilot that plays whole jobs in the other tests. What it cannot do, they blame on the game. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { PLACES } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Autopilot, byCommand } from './autopilot.ts';
import { hoverAt } from './hover.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const SIDES = 8;
const FROM = 240;

describe('the autopilot', () => {
  for (const place of ['larkspur', 'sorrel', 'teasel', 'arnica'])
    it(`comes down in ${place} over the roofs, from every side`, async () => {
      const sim = await startSim(features);
      const { world } = sim;
      const { x, z } = world.define(PLACES, place);
      const pilot = new Autopilot(byCommand(sim));
      pilot.goal = { x, z, land: true };
      const fell: string[] = [];
      for (let i = 0; i < SIDES; i++) {
        const way = (i / SIDES) * 2 * Math.PI;
        hoverAt(sim, x - Math.sin(way) * FROM, z + Math.cos(way) * FROM, 45, way, 25);
        const { craft } = playerCraft(world)!;
        const end = world.time + 70;
        while (!craft.wrecked && !craft.read.landed && world.time < end) {
          pilot.fly();
          sim.advance(0.05);
        }
        if (!craft.read.landed || craft.condition < 1)
          fell.push(`from ${Math.round((way * 180) / Math.PI)}°: ${craft.condition} ${craft.read.height}`);
        if (craft.wrecked) break;
      }
      expect(fell).toEqual([]);
    }, 120_000);
});
