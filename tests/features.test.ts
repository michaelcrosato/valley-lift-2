/** Features come and go without anything else having to change. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineSim, defineState, type SimFeature } from '#kernel/index.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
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

  it('can each go out of a game that is under way, and come back into it', async () => {
    const [one, two, three, four] = [
      ...[await startSim(features), await startSim(features)],
      ...[await startSim(features), await startSim(features)],
    ] as const;
    for (const sim of [one, two, three, four]) sim.advance(1);
    const saves = [one.save()];
    // In the middle of two jobs, with a load on a line, crates in the cabin, people at work, and everybody on the radio.
    storySoFar(one, 8.6, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats']);
    play(one, () => workingOn('wire-gap', 'tie')(one.world));
    storySoFar(two, 12.7, ['emil.radio', 'sorrel.flour']);
    play(two, () => working('fly')(two.world));
    expect([one, two].map((sim) => sim.world.state(Jobs).active?.type)).toEqual(['wire', 'haul']);
    // And with somebody on a ladder against a pole, a wire in his hands.
    storySoFar(three, 8.8, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap']);
    for (let i = 0; i < 200 && three.world.state(Lineside).does !== 'hauls'; i++) three.advance(1);
    expect(three.world.state(Lineside).does).toBe('hauls');
    // And with a pot of soup out of the cabin in his arms, and his lantern in the grass.
    storySoFar(four, 8.8, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap']);
    four.advance(0.1);
    daysLater(four, 1, 17.3);
    play(four, () => four.world.state(Lineside).does === 'counts');
    saves.push(one.save(), two.save(), three.save(), four.save());
    for (const save of saves)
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
