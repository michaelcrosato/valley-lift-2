/** A horn on a mountain, and what three long notes bring up there. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
import { HOME } from '#features/outfit/api.ts';
import { hourOf } from '#features/clock/api.ts';
import { finished, Jobs, quiet } from '#features/jobs/api.ts';
import { findPerson, onAir } from '#features/people/api.ts';
import { playerAt, PLACES, standAt } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow } from '../../../tests/support/journey.ts';
import { met } from './sim.ts';
import { ARNICA, BASKET, RUNA } from './api.ts';
import { beds, spots } from './layout.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const LATER = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap'];
const begin = async (hour: number, done: readonly string[] = LATER): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, done);
  daysLater(sim, 1, hour);
  sim.advance(2);
  return sim;
};
/** The autopilot works until this comes true, and somebody listens. */
const fly = (sim: Simulation, ear: Ear, until: () => boolean, most = 500): void => {
  const pilot = new Autopilot(byCommand(sim));
  const end = sim.world.time + most;
  while (!until()) {
    if (sim.world.time > end) throw new Error(`Nothing after ${most} s`);
    pilot.work();
    sim.advance(0.05);
    ear.frame(0.05);
  }
};
const wait = (sim: Simulation, ear: Ear, seconds: number, until: () => boolean = () => false): void => {
  const end = sim.world.time + seconds;
  while (sim.world.time < end && !until()) {
    sim.advance(0.1);
    ear.frame(0.1);
  }
};

describe('Arnica', () => {
  it('has a hut that somebody can get in and out of', async () => {
    const { world } = await begin(21.5);
    const place = world.define(PLACES, ARNICA);
    for (const spot of Object.values(beds)) expect(spots).toHaveProperty(spot);
    const p = findPerson(world, RUNA)!;
    const bed = standAt(place, place.spots!['hut-in']!);
    expect(Math.hypot(p.x - bed.x, p.z - bed.z)).toBeLessThan(1);
  }, 30_000);

  it('blows good night once, and three times when somebody is to come', async () => {
    for (const [done, calls] of [
      [LATER.slice(0, 3), 1],
      [LATER, 3],
      [[...LATER, BASKET], 1],
    ] as const) {
      const sim = await begin(18.1, done);
      const log = follow(sim);
      while (hourOf(sim.world) < 19.1) sim.advance(0.5);
      const blown = log.filter((e) => e.type === 'arnica:horn');
      expect(blown.map((e) => e.data['calls'])).toEqual([calls]);
      // When she has done so she has her hands free again.
      expect(findPerson(sim.world, RUNA)!.busy).toBeNull();
    }
  }, 90_000);

  it('gets flour, blankets and a radio, and has a question to ask with it', async () => {
    const sim = await begin(18.1);
    const { world } = sim;
    const ear = await Ear.on(sim);
    const ids = (): string[] => ear.heard.map((h) => h.id);
    expect(onAir(world, RUNA)).toBe(false);
    wait(sim, ear, 1.4 * 180, () => ids().includes('arnica.horn.3'));
    expect(ids()).toContain('arnica.horn.3');
    daysLater(sim, 1, 8);
    quiet(world, 0);
    wait(sim, ear, 90, () => world.state(Jobs).offer !== null);
    expect(world.state(Jobs).offer?.about).toBe(BASKET);
    fly(sim, ear, () => playerAt(world)?.place === ARNICA && met(world));
    wait(sim, ear, 40);
    expect(ids()).toContain('arnica.brought.2');
    fly(sim, ear, () => finished(BASKET)(world), 200);
    expect(onAir(world, RUNA)).toBe(true);
    wait(sim, ear, 70);
    expect(ids()).toContain('arnica.radio.5');
    expect(playerAt(world)?.place).not.toBe(HOME);
  }, 120_000);
});
