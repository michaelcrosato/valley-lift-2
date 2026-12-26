/** What people do in a shower: most go in, some have a coat, and nobody is seen putting one on. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation, World } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { hoursAt, rushing } from '#features/clock/api.ts';
import { PLACES, underRoof } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { findPerson, homeOf, indoors, Person, type PersonData } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const TOWN = ['tilda', 'hedda', 'oleg', 'yara', 'emil'] as const;
const who = (world: World, name: (typeof TOWN)[number]): PersonData => findPerson(world, name)!;
const away = (p: PersonData, q: { x: number; z: number } | undefined): number =>
  q ? Math.hypot(p.x - q.x, p.z - q.z) : Infinity;

/** Sorrel early in the afternoon, with a shower that comes over it within seconds and lasts as long as asked. */
const shower = async (hours = 5): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, 13.5);
  sim.send('showers:none', { none: true });
  sim.advance(0.5);
  while (rushing(sim.world)) sim.advance(0.5);
  const { x, z } = sim.world.define(PLACES, 'sorrel');
  const from = hoursAt(sim.world);
  sim.send('showers:add', { from, lasts: hours, x, z, vx: 0, vz: 0, wide: 700, hard: 0.9 });
  return sim;
};
/** Holds a helicopter over a spot for as long as it takes. */
const stay = (
  sim: Simulation,
  x: number,
  z: number,
  height: number,
  seconds: number,
  each?: () => void,
): void => {
  for (let t = 0; t < seconds; t += 0.25) {
    hoverAt(sim, x, z, height);
    sim.advance(0.25);
    each?.();
  }
};

describe('people in a shower', () => {
  it('go in or under a roof, except for whoever likes it', async () => {
    const sim = await shower();
    const { world } = sim;
    sim.advance(110);
    const place = world.define(PLACES, 'sorrel');
    expect(rainAt(world, place.x, place.z)).toBeGreaterThan(0.4);
    for (const name of ['oleg', 'yara', 'emil'] as const)
      expect([name, indoors(world, who(world, name))]).toEqual([name, true]);
    const hedda = who(world, 'hedda');
    expect(underRoof(world, hedda.x, hedda.z)).toBe(true);
    const tilda = who(world, 'tilda');
    expect([tilda.coated, indoors(world, tilda), underRoof(world, tilda.x, tilda.z)]).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('go back to what they were doing when it is over', async () => {
    const sim = await shower(1);
    const { world } = sim;
    sim.advance(100);
    expect(indoors(world, who(world, 'emil'))).toBe(true);
    sim.advance(160);
    for (const name of TOWN) {
      const p = who(world, name);
      expect([name, away(p, homeOf(world, p)) < 0.6, p.coated]).toEqual([name, true, false]);
    }
  });

  it('come out to a helicopter once it is about to land, in what they have for it', async () => {
    const sim = await shower();
    const { world } = sim;
    const { x, z } = world.define(PLACES, 'sorrel');
    sim.advance(110);
    stay(sim, x, z, 90, 25);
    for (const name of ['oleg', 'yara', 'emil'] as const)
      expect([name, indoors(world, who(world, name))]).toEqual([name, true]);
    stay(sim, x, z, 30, 40);
    for (const name of ['oleg', 'yara', 'emil'] as const) {
      const p = who(world, name);
      expect([name, away(p, homeOf(world, p, 'meet')) < 0.6]).toEqual([name, true]);
    }
    expect([who(world, 'oleg').coated, who(world, 'yara').coated]).toEqual([true, true]);
    // She has nothing to put on, and a roof of her own.
    const hedda = who(world, 'hedda');
    expect(underRoof(world, hedda.x, hedda.z)).toBe(true);
  });

  it('are never seen changing', async () => {
    const sim = await shower(1);
    const { world } = sim;
    const { x, z } = world.define(PLACES, 'sorrel');
    const worn = new Map([...world.query(Person)].map(([, p]) => [p.who, p.coated]));
    const seen: string[] = [];
    let changes = 0;
    stay(sim, x, z, 35, 260, () => {
      for (const [, p] of world.query(Person)) {
        if (worn.get(p.who) === p.coated) continue;
        worn.set(p.who, p.coated);
        changes++;
        if (away(p, { x, z }) < 150 && !indoors(world, p)) seen.push(p.who);
      }
    });
    expect(seen).toEqual([]);
    expect(changes).toBeGreaterThan(2);
  });
});
