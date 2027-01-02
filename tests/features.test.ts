/** Features come and go without anything else having to change. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineSim, defineState, type SimFeature, type Simulation } from '#kernel/index.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
import { Ferry } from '#features/ferry/api.ts';
import { Craft, playerCraft } from '#features/flight/api.ts';
import { Jobs, working, workingOn } from '#features/jobs/api.ts';
import { Lineside } from '#features/lineside/api.ts';
import { Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from './support/headless.ts';
import { play } from './support/journey.ts';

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

  /** Games in the middle of something, so that a lot of it is about features that are gone in a moment. */
  const under: Readonly<Record<string, (sim: Simulation) => void>> = {
    'nothing going on': () => undefined,
    // With a load on a line, people at work, and everybody on the radio.
    'a wire over a gap': (sim) => {
      storySoFar(sim, 8.6, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats']);
      play(sim, () => workingOn('wire-gap', 'tie')(sim.world));
      expect(sim.world.state(Jobs).active?.type).toBe('wire');
    },
    'crates in the cabin': (sim) => {
      storySoFar(sim, 12.7, ['emil.radio', 'sorrel.flour']);
      play(sim, () => working('fly')(sim.world));
      expect(sim.world.state(Jobs).active?.type).toBe('haul');
    },
    'somebody on a ladder against a pole, a wire in his hands': (sim) => {
      storySoFar(sim, 8.8, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap']);
      for (let i = 0; i < 200 && sim.world.state(Lineside).does !== 'hauls'; i++) sim.advance(1);
      expect(sim.world.state(Lineside).does).toBe('hauls');
    },
    'a pot of soup out of the cabin in his arms, and his lantern in the grass': (sim) => {
      storySoFar(sim, 8.8, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap']);
      sim.advance(0.1);
      daysLater(sim, 1, 17.3);
      play(sim, () => sim.world.state(Lineside).does === 'counts');
    },
    // On a load that floats, his hands on a rope that hangs over a river.
    'somebody who takes himself over to his brother on a ferry': (sim) => {
      storySoFar(sim, 8.8, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'casper.home', 'ferry-boat']);
      sim.advance(0.1);
      daysLater(sim, 1, 17.2);
      const { world } = sim;
      for (let i = 0; i < 900 && world.state(Ferry).visit?.does !== 'crosses'; i++) sim.advance(0.5);
      expect(world.state(Ferry).visit).toMatchObject({ does: 'crosses', who: 'luka' });
    },
  };
  it.each(Object.keys(under))('can each go out of a game with %s, and come back into it', async (name) => {
    const sim = await startSim(features);
    sim.advance(1);
    under[name]!(sim);
    const save = sim.save();
    for (const { id } of features) {
      const gone = leaning(id);
      const without = await startSim(
        features.filter((f) => !gone.has(f.id)),
        { save },
      );
      without.advance(1);
      const back = await startSim(features, { save: without.save() });
      back.advance(1);
      expect(back.world.time, `without ${id}`).toBeCloseTo(save.time + 2, 1);
    }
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
