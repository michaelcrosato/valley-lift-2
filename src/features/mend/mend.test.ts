/** A dented helicopter, a hammer, and somebody who has better things to do. */
import { beforeAll, describe, expect, it } from 'vitest';
import { playerCraft, type CraftData } from '#features/flight/api.ts';
import { Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Mend, PRICE } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

interface Bench {
  readonly sim: Simulation;
  readonly craft: CraftData;
  readonly events: { type: string; data: Record<string, unknown> }[];
  readonly money: () => number;
  /** Whether the hammer is still in somebody's hand, or on its way. */
  readonly atWork: () => boolean;
}
/** The helicopter on its pad at the camp, with only this much of it in order. */
const bench = async (condition: number, save?: SaveData): Promise<Bench> => {
  const sim = await startSim(features, save ? { save } : {});
  const { craft } = playerCraft(sim.world)!;
  if (!save) craft.condition = condition;
  const events: Bench['events'] = [];
  sim.listen((e) => {
    if (/^(mend|radio:say|jobs|cargo:loaded)/.test(e.type)) events.push({ type: e.type, data: e.data });
  });
  return {
    sim,
    craft,
    events,
    money: () => sim.world.state(Outfit).money,
    atWork: () => {
      const p = findPerson(sim.world, 'dagny')!;
      return p.busy === 'mend' || p.hammer !== null;
    },
  };
};
const count = (b: Bench, type: string): number => b.events.filter((e) => e.type === type).length;
const end = (b: Bench): Record<string, unknown> | undefined =>
  b.events.find((e) => e.type === 'mend:end')?.data;

describe('a damaged helicopter at the camp', () => {
  it('is mended while its engine is off, for what it costs', async () => {
    const b = await bench(0.5);
    const before = b.money();
    b.sim.advance(3);
    expect(count(b, 'mend:begin')).toBe(1);
    // She has to get there first.
    expect(b.craft.condition).toBe(0.5);
    b.sim.advance(45);
    expect(b.craft.condition).toBe(1);
    expect(count(b, 'mend:blow')).toBeGreaterThan(12);
    expect(end(b)).toMatchObject({ whole: true, cost: PRICE / 2 });
    expect(b.money()).toBe(before - PRICE / 2);
    expect(b.atWork()).toBe(false);
  });

  it('is left alone while its engine runs, or when there is nothing worth mending', async () => {
    const running = await bench(0.5);
    running.sim.send('flight:engine', { on: true });
    running.sim.advance(30);
    expect(running.craft.condition).toBe(0.5);
    const fine = await bench(0.99);
    fine.sim.advance(20);
    expect([...running.events, ...fine.events].filter((e) => e.type.startsWith('mend'))).toEqual([]);
  });

  it('stays half mended when the engine is started', async () => {
    const b = await bench(0.2);
    while (b.craft.condition < 0.5) b.sim.advance(0.5);
    const got = b.craft.condition;
    const before = b.money();
    expect(b.atWork()).toBe(true);
    b.sim.send('flight:engine', { on: true });
    b.sim.advance(1);
    expect(end(b)).toMatchObject({ whole: false });
    expect(b.money()).toBe(before - Math.round((got - 0.2) * PRICE));
    expect(b.atWork()).toBe(false);
    b.sim.advance(20);
    expect(b.craft.condition).toBe(got);
  });

  it('is mended to the end in a saved game', async () => {
    const b = await bench(0.4);
    while (b.craft.condition < 0.6) b.sim.advance(0.5);
    const again = await bench(0, JSON.parse(JSON.stringify(b.sim.save())) as SaveData);
    expect(again.sim.world.state(Mend).job).not.toBeNull();
    again.sim.advance(40);
    expect(again.craft.condition).toBe(1);
    expect(end(again)).toMatchObject({ whole: true, cost: Math.round(0.6 * PRICE) });
  });

  it('is loaded as well, one after the other', async () => {
    const b = await bench(0.6);
    b.sim.advance(20);
    expect(count(b, 'jobs:offered')).toBe(1);
    b.sim.send('jobs:accept', {});
    b.sim.advance(90);
    expect(b.craft.condition).toBe(1);
    expect(count(b, 'cargo:loaded')).toBe(2);
  });
});

it('takes about as long as it takes somebody to say what they think of it', async () => {
  const b = await bench(0.3);
  b.sim.advance(8);
  const t = b.sim.world.time;
  while (b.craft.condition < 1 && b.sim.world.time < t + 90) b.sim.advance(0.25);
  const seconds = b.sim.world.time - t;
  expect(seconds).toBeGreaterThan(10);
  expect(seconds).toBeLessThan(40);
});

it('is done by somebody who lives there', async () => {
  const { sim } = await bench(1);
  const places = [...sim.world.content(PLACES)].filter(([, p]) => p.mends !== undefined);
  expect(places.length).toBeGreaterThan(0);
  for (const [id, p] of places) expect(findPerson(sim.world, p.mends!)?.lives).toMatchObject({ place: id });
});
