/** Work that cannot wait, work in the dark, and work nobody pays for. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineSim, type SimFeature, type Simulation } from '#kernel/index.ts';
import { depot, Hold, OPEN, takeOut } from '#features/cargo/api.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { crash, playerCraft } from '#features/flight/api.ts';
import { GIVEN, Jobs, objective, type SlipLine } from '#features/jobs/api.ts';
import { joinNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson, indoors, PEOPLE } from '#features/people/api.ts';
import { goalOf, LANDINGS, PLACES } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { play } from '../../../tests/support/journey.ts';
import { HAULS } from './api.ts';

/** What can be done at the moment, and whether whoever gets it is content. */
const now = {
  ...{ is: false, guest: false, content: false, field: false, dry: 0, pears: false },
  ...{ fetch: false, later: false },
};
/** The empty mown field behind Sorrel. */
const FIELD = 'errand-field';
const nowhere = { client: 'sorrel', to: HOME, crates: [], bonus: 0, once: true } as const;
/** Two errands that are done as soon as they are begun, because they go from the camp to the camp, and one real one. */
const errands = defineSim({
  id: 'errands',
  requires: ['haul', 'sorrel'],
  content: [
    OPEN.entry('pears', { half: 0.2, deep: 0.3, rim: 0.1, holds: 60, of: 'errand.pears' }),
    HAULS.entry('errand.pears', {
      ...{ client: 'sorrel', to: 'sorrel', pay: 50, bonus: 40, urgent: true, once: true },
      crates: [{ kind: 'pears', mass: 40, fragile: 0 }],
      pieces: { of: 'pears', each: 3, text: 'errand.pears' },
      when: () => now.pears,
    }),
    HAULS.entry('errand.fetch', {
      ...{ client: 'sorrel', from: 'sorrel', to: HOME, pay: 80, bonus: 0, urgent: true, once: true },
      crates: [{ kind: 'pears', mass: 40, fragile: 0 }],
      when: () => now.fetch,
    }),
    HAULS.entry('errand.urgent', {
      ...nowhere,
      ...{ pay: 0, urgent: true, extras: [{ text: 'errand.jar', amount: 110 }] },
      when: () => now.is,
    }),
    HAULS.entry('errand.paid', { ...nowhere, pay: 200, urgent: true, when: () => now.is }),
    HAULS.entry('errand.evening', { ...nowhere, pay: 10, urgent: 20, when: () => now.later }),
    HAULS.entry('errand.noon', { ...nowhere, pay: 20, urgent: 13, when: () => now.later }),
    PEOPLE.entry('guest', {
      ...{ name: 'emil.name', figure: 'emil', mass: 70, voice: 110, lives: { place: HOME, home: 'tent' } },
    }),
    HAULS.entry('errand.guest', {
      ...{ client: 'sorrel', to: 'sorrel', pay: 100, bonus: 0, urgent: true, once: true },
      crates: [{ kind: 'flour', mass: 120, fragile: 0 }],
      riders: [{ who: 'guest', lives: { place: 'sorrel', home: 'well' } }],
      when: () => now.guest,
      ends: () => now.content,
    }),
    LANDINGS.entry(FIELD, {
      ...{ name: 'errand.field', by: 'sorrel', at: { x: 20, z: -140, turn: 0 }, radius: 40 },
      when: () => now.field,
    }),
    HAULS.entry('errand.field', {
      ...{ client: 'sorrel', to: FIELD, pay: 100, bonus: 0, urgent: true, once: true },
      crates: [
        { kind: 'flour', mass: 60, fragile: 0 },
        { kind: 'flour', mass: 60, fragile: 0 },
      ],
      when: () => now.field,
      terms: { text: 'errand.terms' },
      goal: (_, stage) => (stage === 'unload' ? { text: 'errand.goal' } : undefined),
      extras: () => [
        { text: 'errand.dry', params: { n: now.dry }, amount: now.dry * 6 },
        { text: 'errand.nothing', amount: 0 },
      ],
    }),
  ],
});
let features: SimFeature[];
beforeAll(async () => {
  features = [...(await allFeatures()), errands];
});

/** At the camp at this hour, with the first job behind you and the next one offered. */
const offered = async (hour: number): Promise<Simulation> => {
  Object.assign(now, { is: false, guest: false, content: false, field: false, dry: 0 });
  Object.assign(now, { pears: false, fetch: false, later: false });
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

  it('that can wait until the evening lets go first what can only wait until noon', async () => {
    const sim = await offered(12);
    const s = sim.world.state(Jobs);
    const { id } = s.offer!;
    now.later = true;
    sim.advance(1);
    expect(s.offer?.about).toBe('errand.noon');
    // Nothing that can wait longer takes its place.
    sim.advance(20);
    expect(s.offer?.about).toBe('errand.noon');
    now.is = true;
    const then: (string | undefined)[] = [];
    for (let n = 0; n < 4; n++) {
      earn(sim);
      sim.advance(10);
      then.push(s.offer?.about);
    }
    expect(then).toEqual(['errand.urgent', 'errand.paid', 'errand.evening', 'sorrel.flour']);
    expect(s.offer?.id).toBe(id);
  });

  it('is taken back when the time for it has passed, and nobody waits by the helicopter for it', async () => {
    const sim = await offered(12);
    const { world } = sim;
    const s = world.state(Jobs);
    now.guest = true;
    sim.advance(1);
    expect(s.offer?.about).toBe('errand.guest');
    const back: string[] = [];
    sim.listen((e) => {
      if (e.type === 'jobs:withdrawn') back.push(e.data.job.about);
    });
    now.guest = false;
    sim.advance(1);
    expect(back).toEqual(['errand.guest']);
    expect(s.offer?.about).toBe('sorrel.flour');
    expect(depot(world, HOME)).toHaveLength(3);
    // Once you have said yes, it is yours.
    now.guest = true;
    sim.advance(1);
    sim.send('jobs:accept', {});
    sim.advance(1);
    now.guest = false;
    sim.advance(2);
    expect(s.active?.about).toBe('errand.guest');
  });

  describe('with somebody along and something heavy', () => {
    const flown = async (until: (sim: Simulation) => boolean): Promise<Simulation> => {
      const sim = await offered(12);
      const { world } = sim;
      now.guest = true;
      sim.advance(1);
      play(sim, () => world.state(Jobs).active?.stage === 'fly');
      const { x, z } = world.define(PLACES, 'sorrel');
      hoverAt(sim, x, z, 20, 1.9);
      play(sim, () => until(sim));
      return sim;
    };

    it('is not over before they are content, and nothing can spoil it by then', async () => {
      const sim = await flown(({ world }) => world.state(Jobs).active?.stage === GIVEN);
      const { world } = sim;
      sim.advance(5);
      expect(world.state(Jobs).slip).toBe(null);
      expect(objective(world)?.text).toBe('haul.goal.given');
      const { entity, craft } = playerCraft(world)!;
      crash(world, entity, craft, 'ground');
      sim.advance(1);
      expect(world.state(Jobs).slip?.lines).toEqual([{ text: 'haul.slip.fee', amount: 100 }]);

      const other = await flown(({ world: w }) => w.state(Jobs).active?.stage === GIVEN);
      now.content = true;
      other.advance(1);
      expect(other.world.state(Jobs).slip?.total).toBe(100);
    }, 60_000);

    it('begins again from the camp when it went wrong halfway', async () => {
      const sim = await flown(({ world }) => findPerson(world, 'guest')!.aboard === null);
      const { world } = sim;
      const s = world.state(Jobs);
      expect(s.active?.stage).toBe('unload');
      const guest = findPerson(world, 'guest')!;
      const { entity, craft } = playerCraft(world)!;
      crash(world, entity, craft, 'ground');
      sim.advance(1);
      expect(s.active).toBe(null);
      sim.send('player:recover', {});
      sim.advance(30);
      expect(s.offer?.about).toBe('errand.guest');
      expect(guest.lives).toMatchObject({ place: HOME, home: 'tent' });
      expect(indoors(world, guest)).toBe(true);
    }, 60_000);
  });

  it('can end in a field, where somebody takes the crates out by hand', async () => {
    const sim = await offered(12);
    const { world } = sim;
    const s = world.state(Jobs);
    now.field = true;
    sim.advance(1);
    expect(s.offer).toMatchObject({ about: 'errand.field', terms: { text: 'errand.terms' } });
    play(sim, () => s.active?.stage === 'fly');
    const goal = goalOf(world, FIELD);
    expect(objective(world)).toMatchObject({ target: { x: goal.x, z: goal.z, land: true } });
    hoverAt(sim, goal.x + 60, goal.z, 20, 1.9);
    play(sim, () => s.active?.stage === 'unload');
    expect(objective(world)).toEqual({ text: 'errand.goal' });

    // Nothing happens by itself, and what is still aboard when you leave has to come back.
    const { entity } = playerCraft(world)!;
    const [first, second] = world.need(entity, Hold).crates.map((c) => c.id);
    sim.advance(20);
    takeOut(world, entity, first!, FIELD);
    sim.advance(1);
    expect(s.active?.stage).toBe('unload');
    hoverAt(sim, goal.x + 90, goal.z, 30);
    sim.advance(1);
    expect(s.active?.stage).toBe('fly');
    play(sim, () => s.active?.stage === 'unload');
    now.dry = 7;
    takeOut(world, entity, second!, FIELD);
    sim.advance(1);
    // What comes to nothing is not on the slip.
    expect(s.slip?.lines).toEqual([
      { text: 'haul.slip.fee', amount: 100 },
      { text: 'errand.dry', params: { n: 7 }, amount: 42 },
    ]);
    expect(depot(world, FIELD)).toHaveLength(0);
  }, 60_000);

  it('can wait somewhere else, says so on its paper, and is not brought out before your eyes', async () => {
    const sim = await offered(12);
    const { world } = sim;
    const s = world.state(Jobs);
    const pad = world.define(PLACES, 'sorrel');
    hoverAt(sim, pad.x + 120, pad.z, 40);
    now.fetch = true;
    sim.advance(2);
    expect(s.offer?.about).toBe('sorrel.flour');
    expect(depot(world, 'sorrel')).toHaveLength(0);
    hoverAt(sim, pad.x + 900, pad.z, 40);
    sim.advance(2);
    expect(s.coming?.about).toBe('errand.fetch');
    expect(depot(world, 'sorrel')).toHaveLength(1);
    const camp = world.define(PLACES, HOME);
    parkAt(sim, camp.x, camp.z);
    sim.advance(20);
    expect(s.offer?.about).toBe('errand.fetch');
    expect(s.offer?.facts.map((f) => [f.label, f.lines[0]?.text])).toEqual([
      ['haul.fact.load', 'haul.fact.crate'],
      ['haul.fact.from', 'places.sorrel'],
      ['haul.fact.to', 'places.larkspur'],
    ]);
    sim.send('jobs:accept', {});
    sim.advance(1);
    expect(objective(world)).toMatchObject({ text: 'haul.goal.back', target: { x: pad.x, z: pad.z } });
  });

  it('is paid by the piece if they are counted, and then nobody asks what broke', async () => {
    const sim = await offered(12);
    const { world } = sim;
    const s = world.state(Jobs);
    now.pears = true;
    sim.advance(1);
    play(sim, () => s.active?.stage === 'fly');
    const { entity } = playerCraft(world)!;
    world.need(entity, Hold).crates[0]!.condition = 0.5;
    const pad = goalOf(world, 'sorrel');
    hoverAt(sim, pad.x, pad.z, 6, pad.heading);
    play(sim, () => s.slip !== null);
    // What is over the rim by then does not count any more. They were in a hurry.
    const n = Number(s.slip!.lines[1]!.params!.n);
    expect(n).toBeGreaterThan(22);
    expect(n).toBeLessThanOrEqual(30);
    expect(s.slip!.lines).toEqual([
      { text: 'haul.slip.fee', amount: 50 },
      { text: 'errand.pears', params: { n }, amount: 3 * n },
    ]);
  }, 60_000);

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
