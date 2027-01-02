/** What rises from the land once a shower has gone by. */
import { beforeAll, describe, expect, it } from 'vitest';
import { HOUR, hoursAt } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import type { SimFeature, World } from '#kernel/index.ts';
import type { Puff } from '#view/puffs.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { lately, letRain, rainAt, wetBy } from './api.ts';
import { Steam, steams } from './view/steam.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const CAMP = { x: -880, z: 1080 };

/** What so many seconds of it put into the air around a spot. */
const breathe = (world: World, seconds: number, max = 900): Puff[] => {
  let seed = 7;
  const puffs: Puff[] = [];
  const steam = new Steam({
    max,
    chance: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    add: (p) => void puffs.push(p),
  });
  const fallen = lately(world);
  const eye = { ...CAMP, y: world.use(Ground).height(CAMP.x, CAMP.z) + 4 };
  for (let t = 0; t < seconds; t += 1 / 30)
    steam.frame(
      1 / 30,
      world,
      eye,
      (x, z) => wetBy(fallen, x, z),
      (x, z) => rainAt(world, x, z),
    );
  return puffs;
};

describe('steam after a shower', () => {
  it('comes off warm wet ground, most of all off roads and woods', () => {
    expect(steams('gravel', false, 0.9, 0, 12)).toBe(1);
    expect(steams('grass', true, 0.9, 0, 12)).toBe(1);
    expect(steams('grass', false, 0.9, 0, 12)).toBeLessThan(0.5);
    // Not in the rain, not at night, not from the river, and not when it is dry.
    expect(steams('gravel', true, 0.9, 0.4, 12)).toBe(0);
    expect(steams('gravel', true, 0.9, 0, 21)).toBe(0);
    expect(steams('water', false, 0.9, 0, 12)).toBe(0);
    expect(steams('gravel', true, 0.05, 0, 12)).toBe(0);
  });

  it('rises around the camp when the rain has gone, and is over within hours', async () => {
    const sim = await startSim(only(features, 'showers', 'larkspur'));
    const { world } = sim;
    sim.send('showers:none', { none: true });
    sim.send('clock:pass', { until: 10 });
    sim.advance(1);
    expect(breathe(world, 30)).toHaveLength(0);

    const from = hoursAt(world);
    letRain(world, { from, lasts: 0.6, ...CAMP, vx: 0, vz: 0, wide: 1200, hard: 1 });
    sim.advance(0.3 * HOUR);
    expect(rainAt(world, CAMP.x, CAMP.z)).toBeGreaterThan(0.8);
    expect(breathe(world, 30).length).toBeLessThan(4);

    sim.advance(0.4 * HOUR);
    const puffs = breathe(world, 60);
    // Enough to see, and never so much that there is no room for dust and smoke.
    expect(puffs.length).toBeGreaterThan(60);
    expect(puffs.reduce((all, p) => all + p.life, 0) / 60).toBeLessThan(180);
    expect(breathe(world, 60, 180).length).toBeLessThan(puffs.length / 3);
    const ground = world.use(Ground);
    for (const p of puffs) {
      expect(p.y).toBeGreaterThan(ground.height(p.x, p.z) + 0.5);
      expect(p.y).toBeLessThan(ground.height(p.x, p.z) + 45);
      expect(Math.hypot(p.x - CAMP.x, p.z - CAMP.z)).toBeGreaterThan(20);
      expect(ground.kind(p.x, p.z)).not.toBe('water');
    }

    sim.advance(3 * HOUR);
    expect(breathe(world, 30)).toHaveLength(0);
  }, 60_000);
});
