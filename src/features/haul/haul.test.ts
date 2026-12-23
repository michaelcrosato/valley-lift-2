/** Work that cannot wait, work in the dark, and work nobody pays for. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineSim, type SimFeature, type Simulation } from '#kernel/index.ts';
import { depot } from '#features/cargo/api.ts';
import { Jobs, type SlipLine } from '#features/jobs/api.ts';
import { joinNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { HAULS } from './api.ts';

const now = { is: false };
const nowhere = { client: 'sorrel', to: HOME, crates: [], bonus: 0, once: true } as const;
/** Two errands that are done as soon as they are begun, because they go from the camp to the camp. */
const errands = defineSim({
  id: 'errands',
  requires: ['haul', 'sorrel'],
  content: [
    HAULS.entry('errand.urgent', {
      ...nowhere,
      ...{ pay: 0, urgent: true, extras: [{ text: 'errand.jar', amount: 110 }] },
      when: () => now.is,
    }),
    HAULS.entry('errand.paid', { ...nowhere, pay: 200, urgent: true, when: () => now.is }),
  ],
});
let features: SimFeature[];
beforeAll(async () => {
  features = [...(await allFeatures()), errands];
});

/** At the camp at this hour, with the first job behind you and the next one offered. */
const offered = async (hour: number): Promise<Simulation> => {
  now.is = false;
  const sim = await startSim(features);
  const { world } = sim;
  const s = world.state(Jobs);
  const { id, type } = { id: 99, type: 'haul' };
  s.done.push({ id, type, about: 'emil.radio', client: 'sorrel', to: 'sorrel', total: 1, time: 0 });
  joinNet(world, 'sorrel');
  sim.send('clock:pass', { until: hour });
  sim.advance(20);
  expect(s.offer?.about).toBe('sorrel.flour');
  return sim;
};
/** Takes what is on offer and gives back what it paid. */
const earn = (sim: Simulation): readonly SlipLine[] => {
  sim.send('jobs:accept', {});
  sim.advance(1);
  const { slip } = sim.world.state(Jobs);
  sim.send('jobs:read', {});
  return slip!.lines;
};

describe('a haul', () => {
  it('that cannot wait goes first, and what was on offer comes back with its crates', async () => {
    const sim = await offered(12);
    const { world } = sim;
    const s = world.state(Jobs);
    const { id } = s.offer!;
    const crates = depot(world, HOME).map((c) => c.id);
    expect(crates.length).toBe(3);
    now.is = true;
    sim.advance(1);
    expect(s.offer?.about).toBe('errand.urgent');
    // Nobody carries anything away while you do the other thing.
    expect(depot(world, HOME).map((c) => c.id)).toEqual(crates);
    expect(earn(sim)).toEqual([{ text: 'errand.jar', amount: 110 }]);
    sim.advance(10);
    expect(s.offer?.about).toBe('errand.paid');
    earn(sim);
    sim.advance(10);
    expect(s.offer).toMatchObject({ id, about: 'sorrel.flour' });
    expect(depot(world, HOME).map((c) => c.id)).toEqual(crates);
  });

  it('is worth a fifth more in the dark', async () => {
    const pay = async (hour: number): Promise<readonly SlipLine[]> => {
      const sim = await offered(hour);
      now.is = true;
      sim.world.state(Jobs).done.push({ ...sim.world.state(Jobs).done[0]!, about: 'errand.urgent' });
      sim.advance(1);
      return earn(sim);
    };
    expect(await pay(12)).toEqual([{ text: 'haul.slip.fee', amount: 200 }]);
    expect(await pay(22)).toEqual([
      { text: 'haul.slip.fee', amount: 200 },
      { text: 'haul.slip.night', amount: 40 },
    ]);
  });
});
