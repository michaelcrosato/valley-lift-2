/** Dagny's table: a drum with a board on it, until somebody needs the drum. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { LOADS, Slung, type Look } from '#features/hook/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { rigging } from '#features/rig/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Wire, WIRE } from './api.ts';
import { drumOf } from './drum.ts';
import { topAt } from './table.ts';

let features: SimFeature[];
const start = async (): Promise<Simulation> => {
  const sim = await startSim(features);
  sim.advance(1);
  storySoFar(sim, 8.6);
  return sim;
};
const wait = (sim: Simulation, seconds: number, done: () => boolean): number => {
  const from = sim.world.time;
  while (!done() && sim.world.time - from < seconds) sim.advance(0.1);
  expect(done()).toBe(true);
  return sim.world.time - from;
};
const offered = (sim: Simulation): boolean => sim.world.state(Jobs).offer?.about === WIRE;
const looks = (sim: Simulation): Look => {
  const { entity, slung } = drumOf(sim.world)!;
  return sim.world.define(LOADS, slung.kind).look!(sim.world, entity);
};

beforeAll(async () => {
  features = await allFeatures();
});

describe('the table', () => {
  it('is cleared before the drum is hooked on, and laid again if nothing comes of it', async () => {
    const sim = await start();
    const { world } = sim;
    const { top } = world.state(Wire);
    const dagny = findPerson(world, 'dagny')!;
    wait(sim, 60, () => offered(sim));
    expect(looks(sim).parts).toMatchObject({ 'reel-board': { shown: true } });

    sim.send('jobs:accept', {});
    let early = false;
    const took = wait(sim, 25, () => {
      early ||= rigging(world, drumOf(world)!.entity) !== undefined;
      return top.on === 'awning' && !top.bends;
    });
    // Soup is not flown, and nobody waits long for that either.
    expect(early).toBe(false);
    expect(took).toBeLessThan(15);
    expect(looks(sim).parts).toMatchObject({ 'reel-board': { shown: false } });
    expect(dagny.holds).toBeNull();
    wait(sim, 3, () => rigging(world, drumOf(world)!.entity) !== undefined);
    expect(dagny.works).toBeNull();

    sim.send('jobs:drop', {});
    wait(sim, 30, () => top.on === 'arms');
    expect(dagny.holds?.kind).toBe('board');
    wait(sim, 20, () => top.on === 'drum' && !top.bends);
    sim.advance(0.5);
    expect([dagny.holds, dagny.works, dagny.busy]).toEqual([null, null, null]);
  });

  it('is somewhere at every moment, also when somebody saves while she carries it', async () => {
    const sim = await start();
    wait(sim, 60, () => offered(sim));
    sim.send('jobs:accept', {});
    wait(sim, 25, () => sim.world.state(Wire).top.on === 'arms');
    const later = await startSim(features, { save: sim.save() });
    const { world } = later;
    expect(findPerson(world, 'dagny')!.holds?.kind).toBe('board');
    wait(later, 20, () => world.state(Wire).top.on === 'awning');
    expect(topAt(world)).toBeDefined();
    expect(findPerson(world, 'dagny')!.holds).toBeNull();
  });

  it('is two crates once the drum is on the bridge, but not before your eyes', async () => {
    const sim = await start();
    const { world } = sim;
    const s = world.state(Wire);
    const { x, z } = world.define(PLACES, HOME);
    world.despawn(s.drum!);
    s.drum = null;
    s.top.on = 'awning';
    world.state(Jobs).done.push({ ...world.state(Jobs).done[0]!, about: WIRE });
    sim.advance(5);
    expect(s.top.on).toBe('awning');
    hoverAt(sim, x + 400, z, 60, 0, 0);
    sim.advance(5);
    expect(s.top.on).toBe('crates');
  });

  it('shows that it has been dropped', async () => {
    const sim = await start();
    const { slung } = drumOf(sim.world)!;
    expect(looks(sim).model).toBeUndefined();
    sim.world.need(drumOf(sim.world)!.entity, Slung).condition = 0.4;
    expect(looks(sim).model).toBe('reel-broken');
    expect(slung.condition).toBe(0.4);
  });
});
