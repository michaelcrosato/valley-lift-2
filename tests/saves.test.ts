/** A game can be put down anywhere and picked up again. */
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Hold, underway } from '#features/cargo/api.ts';
import { hourOf } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { Here } from '#features/landmarks/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { Radio } from '#features/radio/api.ts';
import { Rest, UNTIL } from '#features/rest/api.ts';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { allFeatures, startSim } from './support/headless.ts';
import { play } from './support/journey.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

describe('a saved game', () => {
  /** What must be the same however often it was saved on the way. */
  const facts = (sim: Simulation): unknown => {
    const p = playerCraft(sim.world)!;
    return JSON.parse(
      JSON.stringify([
        sim.world.need(p.entity, Body).p,
        p.craft.fuel,
        sim.world.state(Jobs),
        sim.world.state(Outfit),
        sim.world.need(p.entity, Hold),
        sim.world.state(Radio),
        findPerson(sim.world, 'emil'),
      ]),
    ) as unknown;
  };

  it.each([
    ['while a crate is being carried across', (w: Simulation['world']) => underway(w, HOME) > 0.4],
    ['with a question on the radio', (w: Simulation['world']) => w.state(Radio).question !== null],
    ['in the air over the bridge', (w: Simulation['world']) => w.state(Here).includes('six-arch')],
    ['while it is being unloaded', (w: Simulation['world']) => w.state(Jobs).active?.stage === 'unload'],
  ])('carries on from where it was: %s', async (_, when) => {
    const sim = await startSim(features);
    play(sim, () => when(sim.world));
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const again = await startSim(features, { save });
    expect(facts(again)).toEqual(facts(sim));
    // Both go on to be paid the same.
    play(sim, () => sim.world.state(Jobs).done.length > 0);
    play(again, () => again.world.state(Jobs).done.length > 0);
    expect(again.world.state(Jobs).done[0]!.total).toBe(sim.world.state(Jobs).done[0]!.total);
    expect(Math.abs(again.world.time - sim.world.time)).toBeLessThan(6);
  });

  it('is small enough to write every few seconds', async () => {
    const sim = await startSim(features);
    play(sim, () => sim.world.state(Jobs).active?.stage === 'fly');
    expect(JSON.stringify(sim.save()).length).toBeLessThan(40_000);
  });
});

describe('a game saved by an older version', () => {
  // One or two from every version that somebody has played, named after the day. Never change them: if one stops loading,
  // so does somebody's game. Whoever changed the shape of a state owes it a `migrate`.
  const folder = new URL('saves/', import.meta.url);
  it.each(readdirSync(folder))('loads and goes on: %s', async (name) => {
    const save = JSON.parse(readFileSync(new URL(name, folder), 'utf8')) as SaveData;
    const sim = await startSim(features, { save });
    const { world } = sim;
    expect(world.time).toBe(save.time);
    const { active, done } = world.state(Jobs);
    const before = done.length;
    if (active) {
      play(sim, () => world.state(Jobs).done.length > before);
      const last = world.state(Jobs).done.at(-1)!;
      expect(last.about).toBe(active.about);
      expect(last.total).toBeGreaterThan(100);
    } else {
      // Whoever was asleep wakes up in the morning.
      expect(world.state(Rest).stage).not.toBe('up');
      sim.advance(15);
      expect(world.state(Rest).stage).toBe('up');
      expect(hourOf(world)).toBeCloseTo(UNTIL.morning, 0);
    }
  });
});

describe('the same game twice', () => {
  it('goes the same way when the player does the same things', async () => {
    const [a, b] = [await startSim(features, { seed: 5 }), await startSim(features, { seed: 5 })];
    const c = await startSim(features, { seed: 6 });
    for (const sim of [a, b, c]) play(sim, () => sim.world.time > 60);
    expect(JSON.stringify(a.save())).toBe(JSON.stringify(b.save()));
    expect(JSON.stringify(c.save())).not.toBe(JSON.stringify(a.save()));
  });
});
