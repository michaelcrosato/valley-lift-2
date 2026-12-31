/** Half a radio to a place with no road, and what comes back out of it, which people wear and do not mention. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { nextUp, storySoFar } from '#app/debug/story.ts';
import { depot } from '#features/cargo/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { CLOTHS, PLACES } from '#features/places/api.ts';
import { said, Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { play } from '../../../tests/support/journey.ts';
import { Teasel, TEASEL } from './api.ts';
import site from './site.json' with { type: 'json' };

const RADIO = 'teasel.radio';
const CLOTH = 'teasel.cloth';
let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** A morning at the camp, a while after you were there and the eleven of them have talked it over. */
const morning = async (about: string): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, 8.5, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap']);
  const { world } = sim;
  const { told } = world.state(Talk);
  for (const id of ['hello', 'smoke', 'brother.flour', 'call', 'wants', 'map'])
    told[`teasel.${id}`] = { at: world.time };
  Object.assign(world.state(Teasel), { found: world.time, visits: 2 });
  if (about === CLOTH) {
    told['teasel.ear'] = { at: world.time };
    world.state(Teasel).hears = world.time;
  }
  nextUp(sim, about);
  const jobs = world.state(Jobs);
  jobs.done = jobs.done.filter((d) => d.about !== CLOTH);
  sim.advance(20);
  return sim;
};
/** Everything that is dyed by now, by where it is. */
const dyed = ({ world }: Simulation): string[] =>
  [...world.content(CLOTHS)].filter(([, now]) => now(world) !== undefined).map(([id]) => id);

describe('half a radio', () => {
  it('is flown to a place without a beacon, hangs in the washing, and makes nobody any louder', async () => {
    const sim = await morning(RADIO);
    const { world } = sim;
    const jobs = world.state(Jobs);
    expect(jobs.offer).toMatchObject({ about: RADIO, to: TEASEL });
    play(sim, () => jobs.active?.stage === 'fly');
    hoverAt(sim, site.x - 60, site.z + 160, 25, 0.3);
    play(sim, () => jobs.slip !== null);
    expect(said('teasel.brought')(world)).toBe(true);
    expect(depot(world, TEASEL)).toHaveLength(3);
    expect(dyed(sim)).toEqual([]);
    const s = world.state(Teasel);
    expect(s.hears).toBe(null);
    sim.send('jobs:read', {});
    // He strings it up while you are still there, and has carried the crates in by then.
    sim.advance(140);
    expect(s.hears).not.toBe(null);
    expect(depot(world, TEASEL)).toHaveLength(0);
    // It has an ear and no mouth.
    expect(onNet(TEASEL)(world)).toBe(false);
    // Nobody at the camp waits for a pilot to look before they sew.
    expect(dyed(sim)).toEqual(['larkspur-sock']);
    const windsock = world.content(CLOTHS).get('larkspur-sock')!;
    expect(windsock(world)).toBe(windsock(world));
  }, 60_000);

  it('is paid for in cloth, which you fetch, and which Sorrel wears from then on', async () => {
    const sim = await morning(CLOTH);
    const { world } = sim;
    const jobs = world.state(Jobs);
    expect(jobs.offer).toMatchObject({ about: CLOTH, to: 'sorrel' });
    // There is nothing to load at the camp: it lies ready where it was woven.
    expect(depot(world, HOME)).toHaveLength(0);
    expect(depot(world, TEASEL)).toHaveLength(2);
    sim.send('jobs:accept', {});
    sim.advance(1);
    expect(objective(world)).toMatchObject({ text: 'haul.goal.back', target: { x: site.x, z: site.z } });
    hoverAt(sim, site.x - 60, site.z + 160, 25, 0.3);
    // One dyer with a cart takes his time.
    play(sim, () => jobs.active?.stage === 'fly');
    expect(depot(world, TEASEL)).toHaveLength(0);
    expect(said('teasel.cloth.loading')(world)).toBe(true);
    const sorrel = world.define(PLACES, 'sorrel');
    hoverAt(sim, sorrel.x + 120, sorrel.z + 60, 30);
    play(sim, () => jobs.slip !== null);
    sim.advance(5);
    // They do not put it on before your eyes.
    expect(world.state(Teasel).worn.sorrel).toBe(false);
    hoverAt(sim, sorrel.x + 1500, sorrel.z, 60);
    sim.advance(2);
    expect(dyed(sim)).toEqual(expect.arrayContaining(['sorrel-awning', 'hedda']));
  }, 60_000);
});
