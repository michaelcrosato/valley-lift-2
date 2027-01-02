/** The landing light looks after itself, and still does as it is told. */
import { beforeAll, describe, expect, it } from 'vitest';
import { playerCraft, setEngine } from '#features/flight/api.ts';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Lights } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** The helicopter on its pad at this hour, with its engine running. */
const at = async (hour: number, save?: SaveData): Promise<Simulation> => {
  const sim = await startSim(features, save ? { save } : {});
  if (!save) {
    sim.send('clock:pass', { until: hour });
    engine(sim, 'running');
  }
  sim.advance(0.5);
  return sim;
};
const engine = (sim: Simulation, to: 'running' | 'stopping'): void => {
  const p = playerCraft(sim.world)!;
  setEngine(sim.world, p.entity, p.craft, to);
};
const on = (sim: Simulation): boolean => sim.world.need(playerCraft(sim.world)!.entity, Lights).on;

describe('the landing light', () => {
  it('stays off by day and goes on in the dark', async () => {
    expect(on(await at(12))).toBe(false);
    expect(on(await at(21))).toBe(true);
    expect(on(await at(4))).toBe(true);
  });

  it('goes on at dusk while flying, and off at dawn', async () => {
    const sim = await at(18);
    expect(on(sim)).toBe(false);
    sim.send('clock:pass', { until: 18.3 });
    sim.advance(0.5);
    expect(on(sim)).toBe(true);
    sim.send('clock:pass', { until: 6.5 });
    sim.advance(0.5);
    expect(on(sim)).toBe(false);
  });

  it('goes off with the engine', async () => {
    const sim = await at(21);
    engine(sim, 'stopping');
    sim.advance(0.5);
    expect(on(sim)).toBe(false);
  });

  it('stays the way the pilot switched it', async () => {
    const sim = await at(21);
    sim.send('lights:switch', {});
    sim.advance(5);
    expect(on(sim)).toBe(false);
    sim.send('lights:switch', {});
    sim.advance(5);
    expect(on(sim)).toBe(true);
    // By day it may be on as well, for being seen.
    const noon = await at(12);
    noon.send('lights:switch', {});
    noon.advance(5);
    expect(on(noon)).toBe(true);
  });

  it('is still switched the same way in a loaded game', async () => {
    const sim = await at(21);
    sim.send('lights:switch', {});
    sim.advance(1);
    expect(on(await at(21, sim.save()))).toBe(false);
  });
});
