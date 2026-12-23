/** Features come and go without anything else having to change. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineSim, defineState, type SimFeature } from '#kernel/index.ts';
import { Craft, playerCraft } from '#features/flight/api.ts';
import { Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from './support/headless.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** Everything that cannot run without a feature, and the feature itself. */
const leaning = (id: string): Set<string> => {
  const out = new Set([id]);
  for (let before = 0; before !== out.size;) {
    before = out.size;
    for (const f of features) if (f.requires?.some((r) => out.has(r))) out.add(f.id);
  }
  return out;
};

describe('the features', () => {
  it('are all found', () => {
    expect(features.length).toBeGreaterThan(15);
    expect(new Set(features.map((f) => f.id)).size).toBe(features.length);
  });

  it('can each be left out, with whatever needs them, and the rest still runs', async () => {
    const tried: string[] = [];
    for (const { id } of features) {
      const gone = leaning(id);
      const sim = await startSim(features.filter((f) => !gone.has(f.id)));
      sim.advance(2);
      expect(sim.world.time, `without ${[...gone].join(', ')}`).toBeCloseTo(2, 1);
      tried.push(id);
    }
    expect(tried).toEqual(features.map((f) => f.id));
  });

  it('keep the data of one that is missing for a while', async () => {
    const all = await startSim(features);
    all.advance(20);
    const gone = leaning('talk');
    const without = await startSim(
      features.filter((f) => !gone.has(f.id)),
      { save: all.save() },
    );
    without.advance(1);
    const back = await startSim(features, { save: without.save() });
    const told = (sim: typeof all): Record<string, unknown> => sim.world.state(Talk).told;
    expect(Object.keys(told(all)).length).toBeGreaterThan(0);
    expect(told(back)).toEqual(told(all));
  });

  it('can be added to from outside: hail that slowly wears the helicopter down', async () => {
    const Hail = defineState('test.hail', () => ({ stones: 0 }));
    const hail = defineSim({
      id: 'test-hail',
      requires: ['flight', 'weather'],
      states: [Hail],
      systems: [
        {
          id: 'test-hail.fall',
          phase: 'react',
          every: 0.5,
          run(world) {
            world.state(Hail).stones += 10;
            for (const [, craft] of world.query(Craft)) craft.condition -= 0.001;
          },
        },
      ],
    });
    const sim = await startSim([...features, hail]);
    sim.advance(5);
    expect(sim.world.state(Hail).stones).toBeGreaterThanOrEqual(90);
    expect(playerCraft(sim.world)!.craft.condition).toBeLessThan(1);
  });
});
