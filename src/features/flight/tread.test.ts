/** What the skids stand on, and whether one can tell by ear. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { parkAt } from '#app/debug/hover.ts';
import { filter, strength, type Samples } from '#audio/dsp.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { clank, crunch, underSkids, type Under } from './audio/skids.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** Stands it there, in a place's own axes, and asks what is under it. */
const standing = (sim: Simulation, place: string, x: number, z: number): Under => {
  const { world } = sim;
  const p = world.define(PLACES, place);
  const at = fromSite(p, x, z);
  parkAt(sim, at.x, at.z, p.heading);
  sim.advance(0.5);
  const { craft, entity } = playerCraft(world)!;
  expect(craft.skids.some((s) => s.on)).toBe(true);
  return underSkids(world.use(Ground), craft.skids, world.need(entity, Body).p);
};

describe('what the skids stand on', () => {
  it('is steel on the pad of the camp, half of it on the edge, and grass a little way off', async () => {
    const sim = await startSim(features);
    const pad = standing(sim, 'larkspur', 0, 0);
    expect(pad.steel).toBeCloseTo(1, 6);
    expect(pad).toMatchObject({ stones: 0, water: 0 });
    const edge = standing(sim, 'larkspur', 7.9, 0);
    expect(edge.steel).toBeGreaterThan(0.3);
    expect(edge.steel).toBeLessThan(0.7);
    expect(standing(sim, 'larkspur', 0, -24)).toEqual({ steel: 0, stones: 0, water: 0 });
  });

  it('is earth on the pad of the village, which crunches a little and does not ring', async () => {
    const under = standing(await startSim(features), 'sorrel', 0, 0);
    expect(under.steel).toBe(0);
    expect(under.stones).toBeGreaterThan(0.2);
    expect(under.stones).toBeLessThan(0.5);
  });
});

describe('the sound of it', () => {
  /** What is left of its strength from `after` seconds on. */
  const lasts = (x: Samples, after: number): number => {
    const from = Math.round(after * 48000);
    return strength(x.slice(from, from + 9600)) / strength(x.slice(0, 9600));
  };
  const above = (x: Samples, hertz: number): number =>
    strength(filter(x.slice(), 'high', hertz, 0.707, false)) / strength(x);

  it('tells steel from stones: one rings on, the other is all small clicks', () => {
    const [steel, stones] = [clank(), crunch()];
    expect(lasts(steel, 0.25)).toBeGreaterThan(3 * lasts(stones, 0.25));
    expect(above(stones, 2500)).toBeGreaterThan(1.6 * above(steel, 2500));
  });
});
