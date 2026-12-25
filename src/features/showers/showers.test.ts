/** Showers in the real valley: when they come, what they do to the air, and that everybody gets the same ones. */
import { beforeAll, describe, expect, it } from 'vitest';
import { HOUR, hoursAt } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { sightAt, windAt } from '#features/weather/api.ts';
import { vec3, type SimFeature, type Simulation, type World } from '#kernel/index.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import {
  letRain,
  namedFalling,
  namedRain,
  rainAt,
  rainsAt,
  Showers,
  showersOn,
  spotIn,
  staysDry,
  wetAt,
  type Shower,
} from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const CAMP = { x: -880, z: 1080 };
/** One that hardly moves, a kilometre from the camp, and is at its worst after a quarter of an hour. */
const still = (world: World, x: number, z: number): Shower => {
  const from = hoursAt(world) - 0.5;
  return { from, lasts: 2, x, z, vx: 0, vz: 0, wide: 600, hard: 1 };
};
const alone = async (these = features): Promise<Simulation> => {
  const sim = await startSim(these);
  sim.send('showers:none', { none: true });
  sim.advance(0.5);
  return sim;
};

describe('showers', () => {
  it('leave the first morning dry and reach the camp around noon', async () => {
    const { world } = await startSim(features);
    const hours = (from: number, to: number): number => {
      let most = 0;
      for (let h = from; h < to; h += 0.05) {
        world.state(Showers).now = rainsAt(world, h);
        most = Math.max(most, rainAt(world, CAMP.x, CAMP.z));
      }
      return most;
    };
    expect(rainsAt(world, 10.8)).toHaveLength(0);
    expect(hours(8.6, 11.3)).toBeLessThan(0.05);
    expect(hours(11.4, 12.6)).toBeGreaterThan(0.8);
    expect(hours(13.2, 24)).toBe(0);
  });

  it('are the same for the same game, and different for another', () => {
    const list = (seed: number): string => JSON.stringify([2, 3, 4, 5, 6].map((day) => showersOn(day, seed)));
    expect(list(7)).toBe(list(7));
    expect(list(7)).not.toBe(list(8));
    // Over a month there are dry days and wet ones.
    const days = Array.from({ length: 30 }, (_, i) => showersOn(i + 2, 7).length);
    expect(days.filter((n) => n === 0).length).toBeGreaterThan(5);
    expect(days.filter((n) => n > 0).length).toBeGreaterThan(10);
  });

  it('come and go without a jump', async () => {
    const { world } = await startSim(features);
    let was = 0;
    let most = 0;
    for (let s = 0; s < 3 * HOUR; s++) {
      world.state(Showers).now = rainsAt(world, 10.8 + s / HOUR);
      const now = rainAt(world, CAMP.x, CAMP.z);
      most = Math.max(most, Math.abs(now - was));
      was = now;
    }
    // A second later it never rains more than a little harder.
    expect(most).toBeLessThan(0.04);
  });

  it('blow outward over the ground, down in the middle, and hide what is behind them', async () => {
    const sim = await alone();
    const { world } = sim;
    const ground = world.use(Ground);
    const [x, z] = [-900, 1900];
    const above = (dx: number, dz: number, up: number): ReturnType<typeof vec3> =>
      vec3(x + dx, ground.height(x + dx, z + dz) + up, z + dz);
    const before = windAt(vec3(), world, above(0, 0, 60));
    const [eastBefore, westBefore] = [
      windAt(vec3(), world, above(420, 0, 6)),
      windAt(vec3(), world, above(-420, 0, 6)),
    ];
    const clear = sightAt(world, above(0, 0, 20));
    sim.send('showers:add', still(world, x, z));
    sim.advance(0.5);
    expect(rainAt(world, x, z)).toBeGreaterThan(0.9);
    expect(windAt(vec3(), world, above(0, 0, 60)).y - before.y).toBeLessThan(-1);
    expect(windAt(vec3(), world, above(420, 0, 6)).x - eastBefore.x).toBeGreaterThan(3);
    expect(windAt(vec3(), world, above(-420, 0, 6)).x - westBefore.x).toBeLessThan(-3);
    expect(clear).toBeGreaterThan(10_000);
    expect(sightAt(world, above(0, 0, 20))).toBeLessThan(1200);
  });

  it('leave the ground wet for a while', async () => {
    const sim = await alone(only(features, 'showers'));
    const { world } = sim;
    const shower = { ...still(world, CAMP.x, CAMP.z), from: hoursAt(world) - 0.02, lasts: 0.4 };
    sim.send('showers:add', shower);
    sim.advance(0.2 * HOUR);
    expect(wetAt(world, CAMP.x, CAMP.z)).toBeGreaterThan(0.9);
    sim.advance(0.3 * HOUR);
    expect(rainAt(world, CAMP.x, CAMP.z)).toBe(0);
    const after = wetAt(world, CAMP.x, CAMP.z);
    expect(after).toBeGreaterThan(0.4);
    sim.advance(HOUR);
    expect(wetAt(world, CAMP.x, CAMP.z)).toBeLessThan(0.3 * after);
  });

  it('can wait until somebody is ready for one, and then comes as hard as ever', async () => {
    const sim = await alone(only(features, 'showers', 'larkspur'));
    const { world } = sim;
    const from = hoursAt(world);
    const one: Shower = { from, lasts: 4, x: CAMP.x, z: -1200, vx: 0, vz: 10, wide: 600, hard: 1 };
    letRain(world, { ...one, name: 'ours', waits: null });
    const here = (): ReturnType<typeof namedFalling> => namedFalling(world, 'ours');
    // It gathers, and then stands there for longer than it would otherwise live.
    sim.advance(1.2 * HOUR);
    const full = here()!;
    expect(full.hard).toBeGreaterThan(0.95);
    sim.advance(5 * HOUR);
    expect(here()).toEqual(full);
    expect(staysDry(['larkspur'], 2)(world)).toBe(true);

    letRain(world, { ...namedRain(world, 'ours')!, waits: hoursAt(world) });
    expect(world.state(Showers).own).toHaveLength(1);
    expect(staysDry(['larkspur'], 2)(world)).toBe(false);
    expect(staysDry(['larkspur'], 2, ['ours'])(world)).toBe(true);
    sim.advance(100);
    expect(here()!.z).toBeCloseTo(-200, -1);
    expect(here()!.hard).toBeGreaterThan(0.95);
    expect(rainAt(world, CAMP.x, CAMP.z)).toBe(0);
    sim.advance(120);
    expect(rainAt(world, CAMP.x, CAMP.z)).toBeGreaterThan(0.9);
    // And nobody has to remember it for ever.
    sim.advance(6 * HOUR);
    expect(world.state(Showers).own).toHaveLength(0);
  }, 60_000);

  it('knows the way up the valley', () => {
    const camp = spotIn(-1344, 367);
    expect(Math.hypot(camp.x - CAMP.x, camp.z - CAMP.z)).toBeLessThan(2);
  });
});
