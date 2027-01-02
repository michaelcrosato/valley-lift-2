/** What she says after every job, in one way or another, and never in two. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { storySoFar } from '#app/debug/story.ts';
import { rushing } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { quiet } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { PLACES } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** The helicopter stands at the camp, nobody calls with work, and everything she says is written down. */
const camp = async (hour: number, rain = false): Promise<{ sim: Simulation; said: string[] }> => {
  const sim = await startSim(features);
  storySoFar(sim, hour);
  quiet(sim.world, 2000);
  sim.send('showers:none', { none: true });
  sim.advance(0.5);
  while (rushing(sim.world)) sim.advance(0.5);
  if (rain) {
    const { x, z } = sim.world.define(PLACES, HOME);
    sim.send('showers:add', { from: hour - 0.5, lasts: 5, x, z, vx: 0, vz: 0, wide: 700, hard: 0.9 });
  }
  const said: string[] = [];
  sim.listen((e) => {
    if (e.type === 'radio:say' && e.data.who === 'dagny') said.push(e.data.line);
  });
  return { sim, said };
};
const free = (said: readonly string[]): string[] => said.filter((id) => id.startsWith('dagny.free'));

describe('Dagny, when there is no work', () => {
  it.each([
    [11, false, /^dagny\.free\.\d$/],
    [11, true, /^dagny\.free\.rain/],
    [18.5, false, /^dagny\.free\.evening/],
  ])('says so once, and as it is at %f h, rain %s', async (hour, rain, like) => {
    const { sim, said } = await camp(hour, rain);
    sim.advance(120);
    expect(free(said)).toHaveLength(1);
    expect(free(said)[0]).toMatch(like);
  });
});

describe('Dagny, when you come home', () => {
  const land = (sim: Simulation): void => {
    const { entity: craft } = playerCraft(sim.world)!;
    sim.world.emit('flight:touchdown', { craft, speed: 0.5, drift: 0, grade: 'soft', aloft: 90 });
    sim.advance(3);
  };
  it.each([
    [10, 2, /^dagny\.home\.\d$/],
    [19, 2, /^dagny\.home\.dark/],
    [22.5, 1, /^dagny\.late/],
  ])('greets you once, and as it is at %f h', async (hour, times, like) => {
    const { sim, said } = await camp(hour);
    for (let i = 0; i < times; i++) land(sim);
    const home = said.filter((id) => /^dagny\.(home|late)/.test(id));
    expect(home).toHaveLength(1);
    expect(home[0]).toMatch(like);
  });
});
