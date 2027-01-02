/** Lying down at the camp: when that is on offer, how long it lasts, and what has happened by the time you get up. */
import { beforeAll, describe, expect, it } from 'vitest';
import { storySoFar } from '#app/debug/story.ts';
import { HOUR, hourOf } from '#features/clock/api.ts';
import { AIRFRAMES, playerCraft, type CraftData } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { Weather } from '#features/weather/api.ts';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { mayRest, nextRest, Rest, UNTIL } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

interface Camp {
  readonly sim: Simulation;
  readonly world: World;
  readonly craft: CraftData;
  /** Everything said or offered, with the stage of the rest it happened in. */
  readonly heard: { type: string; line: string; stage: string }[];
  /** Goes on until they are up, and says what the hour was all along. */
  readonly sleep: (most?: number) => number[];
}
const watch = (sim: Simulation): Camp => {
  const { world } = sim;
  const heard: Camp['heard'] = [];
  sim.listen((e) => {
    if (e.type === 'radio:say' || e.type === 'jobs:offered' || e.type === 'rest:over')
      heard.push({
        type: e.type,
        line: 'line' in e.data ? e.data.line : '',
        stage: world.state(Rest).stage,
      });
  });
  return {
    sim,
    world,
    craft: playerCraft(world)!.craft,
    heard,
    sleep(most = 20) {
      const hours: number[] = [];
      const end = world.time + most;
      do {
        sim.advance(0.05);
        hours.push(hourOf(world));
      } while (world.state(Rest).stage !== 'up' && world.time < end);
      return hours;
    },
  };
};
/** At the camp at this hour, when the first jobs are done, and somebody has asked for something if there is anything. */
const campAt = async (hour: number, done?: readonly string[]): Promise<Camp> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, done);
  sim.advance(19);
  return watch(sim);
};

describe('resting at the camp', () => {
  it('is not on offer before the first job is paid, or with the engine running', async () => {
    const fresh = await startSim(features);
    fresh.advance(1);
    expect(mayRest(fresh.world)).toBe(false);
    fresh.send('rest:begin', {});
    fresh.advance(1);
    expect(fresh.world.state(Rest).stage).toBe('up');

    const { sim, world } = await campAt(10);
    expect(mayRest(world)).toBe(true);
    sim.send('flight:engine', { on: true });
    sim.advance(1);
    expect(mayRest(world)).toBe(false);
  });

  it('is until the evening by day, and until the morning after that', async () => {
    const at = async (hour: number): Promise<string> => {
      const { sim, world } = await campAt(hour);
      sim.send('fog:hold', { deep: 0 });
      sim.advance(0.1);
      return nextRest(world).until;
    };
    expect(await at(7)).toBe('evening');
    expect(await at(15.5)).toBe('evening');
    // It is as good as evening by then.
    expect(await at(16.8)).toBe('morning');
    expect(await at(23)).toBe('morning');
    expect(await at(5.8)).toBe('evening');
  });

  it('lets hours go by in seconds, and ends in the evening light', async () => {
    const { sim, world, sleep } = await campAt(10);
    const before = world.time;
    sim.send('rest:begin', {});
    const hours = sleep();
    expect(world.state(Rest).stage).toBe('up');
    expect(hourOf(world)).toBeGreaterThanOrEqual(UNTIL.evening);
    expect(hourOf(world)).toBeLessThan(UNTIL.evening + 0.05);
    expect(world.time - before).toBeLessThan(9);
    // Never backwards, and never more than a quarter of an hour between two pictures.
    const steps = hours.slice(1).map((h, i) => h - hours[i]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(0.25);
    expect(nextRest(world).until).toBe('morning');
  });

  it('ends when the pilot has had enough of it', async () => {
    const { sim, world, sleep } = await campAt(20);
    sim.send('rest:begin', {});
    sim.advance(3);
    const then = hourOf(world);
    sim.send('rest:stop', {});
    sleep();
    expect(world.state(Rest).stage).toBe('up');
    expect((hourOf(world) - then + 24) % 24).toBeLessThan(0.3);
    expect(hourOf(world)).not.toBeCloseTo(UNTIL.morning, 1);
  });

  it('leaves the pilot alone meanwhile, and somebody says something afterwards', async () => {
    const { sim, heard, sleep } = await campAt(20);
    heard.length = 0;
    sim.send('rest:begin', {});
    sleep();
    sim.advance(3);
    const over = heard.findIndex((e) => e.type === 'rest:over');
    expect(heard.slice(0, over)).toEqual([]);
    expect(heard.slice(over).map((e) => e.line)).toContain('rest.morning.first');
  });

  it('is a nap by day: somebody who has work is worth getting up for, and the night is not', async () => {
    const { sim, world, heard, sleep } = await campAt(10.5, [
      ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats', 'wire-gap', 'heavy.flour'],
    ]);
    const jobs = world.state(Jobs);
    expect([jobs.offer, jobs.coming]).toEqual([null, null]);
    heard.length = 0;
    sim.send('rest:begin', {});
    sleep();
    // They eat before they ask.
    expect(hourOf(world)).toBeGreaterThan(12.6);
    expect(hourOf(world)).toBeLessThan(13.6);
    sim.advance(12);
    expect(heard.map((e) => e.type)).toContain('jobs:offered');
    expect(heard.filter((e) => e.type === 'radio:say')[0]!.line).toMatch(/^rest\.called\./);
    // It was heard, and turned down for now. So one can go back to sleep, and nobody asks twice.
    expect(mayRest(world)).toBe(true);
    sim.send('rest:begin', {});
    sleep();
    expect(hourOf(world)).toBeCloseTo(UNTIL.evening, 1);
  });

  it('is long enough to mend and fill the helicopter, for what that costs', async () => {
    const { sim, world, craft, sleep } = await campAt(20);
    const { money } = world.state(Outfit);
    craft.condition = 0.5;
    const most = world.define(AIRFRAMES, craft.airframe).fuelMax;
    craft.fuel = 0.3 * most;
    sim.send('rest:begin', {});
    sleep();
    expect(craft.condition).toBe(1);
    expect(craft.fuel).toBeGreaterThan(0.7 * most);
    expect(world.state(Rest).mended).toBe(70);
    expect(money - world.state(Outfit).money).toBeGreaterThan(70);
    const dagny = findPerson(world, 'dagny')!;
    expect([dagny.busy, dagny.hammer]).toEqual([null, null]);
  });

  it('goes on where it was in a saved game', async () => {
    const { sim } = await campAt(10);
    sim.send('rest:begin', {});
    sim.advance(2.5);
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const again = watch(await startSim(features, { save }));
    expect(again.world.state(Rest).stage).toBe('sleeps');
    again.sleep();
    expect(again.world.state(Rest).stage).toBe('up');
    expect(hourOf(again.world)).toBeCloseTo(UNTIL.evening, 1);
  });

  it('leaves the open job open', async () => {
    const { sim, world, sleep } = await campAt(10, ['emil.radio', 'sorrel.flour']);
    while (!world.state(Jobs).offer && world.time < 60) sim.advance(1);
    const offer = world.state(Jobs).offer?.about;
    expect(offer).toBe('sorrel.pump');
    // Something more urgent comes up at noon and is over by the evening. Whoever sleeps hears nothing of it.
    const news: string[] = [];
    sim.listen((e) => {
      if (e.type === 'jobs:offered' || e.type === 'jobs:withdrawn')
        news.push(`${e.type} ${e.data.job.about}`);
    });
    sim.send('rest:begin', {});
    sleep();
    expect(world.state(Jobs).offer?.about).toBe(offer);
    expect(news).toEqual([]);
  });

  it('brings the same wind to whoever sleeps and whoever waits', async () => {
    const slept = await campAt(14.2);
    // Nothing but the weather, because it takes nine minutes until the evening.
    const waited = await startSim(only(features, 'showers', 'fog'));
    waited.send('clock:pass', { until: 14.2 });
    waited.advance(19);
    expect(hourOf(waited.world)).toBeCloseTo(hourOf(slept.world), 3);
    slept.sim.send('rest:begin', {});
    slept.sleep();
    const [there, here] = [slept.world.state(Weather), waited.world.state(Weather)];
    const before = here.toward;
    waited.advance((UNTIL.evening - hourOf(waited.world)) * HOUR);
    expect(Math.abs(here.toward - before)).toBeGreaterThan(0.01);
    expect(there.toward).toBeCloseTo(here.toward, 2);
    expect(there.wind).toBeCloseTo(here.wind, 1);
  });
});
