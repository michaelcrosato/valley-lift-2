/** The ferry: from a gravel bank up the river on a line, a rope over the water, and two brothers who use it every evening. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { daysLater, nextUp, storySoFar } from '#app/debug/story.ts';
import { dayOf, hourOf } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Afloat } from '#features/hook/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { findPerson, Person } from '#features/people/api.ts';
import { STRANDS } from '#features/telegraph/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { BOAT, Ferry, goes, isRope, ropeId } from './api.ts';
import { boatOf } from './boat.ts';
import { BY, LUKA, OLEG } from './crew.ts';
import { look } from './look.ts';
import { BANKS, far, LEVEL, moored, postAt, shore, STONES } from './water.ts';

const STORY = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats'],
  ...['wire-gap', 'casper.home', 'bicycle'],
];

let features: SimFeature[];
/** The whole job as it was at certain moments, and everything that happened in it. */
const saved = new Map<string, SaveData>();
let whole: Happened[];
/** The deepest that anybody ever stood in the river, metres, and the furthest Oleg was from the middle of his boat. */
let wades = 0;
let strays = 0;

const stage = (world: World): string | undefined => world.state(Jobs).active?.stage;
const boat = (world: World) => boatOf(world)!;
const person = (world: World, who: string) => findPerson(world, who)!;
const paid = (world: World) => world.state(Jobs).done.find((d) => d.about === BOAT);
const lines = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => (e.data as { line: string }).line);
const happened = (log: readonly Happened[], type: string): Happened[] => log.filter((e) => e.type === type);
const from = async (name: string): Promise<{ sim: Simulation; world: World; log: Happened[] }> => {
  const sim = await startSim(features, { save: structuredClone(saved.get(name)!) });
  return { sim, world: sim.world, log: follow(sim) };
};
const pass = (sim: Simulation, seconds: number, done = (): boolean => false): void => {
  for (let t = 0; t < seconds && !done(); t += 0.5) sim.advance(0.5);
};
const BOTH = BANKS.map(ropeId);
const ropes = (world: World): string[] =>
  [...world.content(STRANDS).values()].flatMap((of) => of(world).map((r) => r.id)).filter(isRope);
/** You have let go of her, and wait high above the meadow with your hands off the sticks. */
const letGo = (sim: Simulation): void => {
  sim.send('hook:free', {});
  sim.advance(0.1);
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
  hoverAt(sim, 740, -690, 40);
};
/** Nobody walks on water, or through it. */
const watch = (world: World): void => {
  const ground = world.use(Ground);
  for (const [, p] of world.query(Person)) {
    if (p.aboard || p.deck) continue;
    const off = Math.hypot(p.x - shore('sorrel').x, p.z - shore('sorrel').z);
    if (off < 60) wades = Math.max(wades, LEVEL - ground.height(p.x, p.z));
  }
  const { does } = world.state(Ferry).his;
  const p = person(world, OLEG);
  if (!goes(world) && p.busy === BY && ['aboard', 'throws', 'hauls', 'holds'].includes(does))
    strays = Math.max(strays, far(p, boat(world).body.p));
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await startSim(features);
  const { world } = sim;
  sim.advance(1);
  storySoFar(sim, 8.6, STORY);
  nextUp(sim, BOAT);
  whole = follow(sim);
  const keep = (name: string, done: () => boolean, most = 300): void => {
    play(sim, () => (watch(world), done()), most);
    saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
  };
  keep('aboard', () => stage(world) === 'bar');
  keep('hook', () => stage(world) === 'hook');
  keep('tow', () => world.state(Ferry).at === 'river');
  keep('cross', () => stage(world) === 'cross');
  keep('up', () => stage(world) === 'given');
  keep('meets', () => world.state(Ferry).visit?.does === 'meets');
  keep('home', () => paid(world) !== undefined && world.state(Ferry).visit === null);
}, 240_000);

describe('a ferry for two villages', () => {
  it('comes off the stones and up the river on a line, and is paid for', () => {
    const { slip } = happened(whole, 'jobs:paid').at(-1)!.data as { slip: { total: number } };
    expect(slip.total).toBeGreaterThanOrEqual(320);
    for (const type of ['ferry:climbed', 'ferry:afloat', 'ferry:held', 'ferry:up', 'ferry:meets'])
      expect(happened(whole, type)).toHaveLength(1);
    expect(happened(whole, 'ferry:tied').map((e) => e.data['at'])).toEqual(['teasel', 'sorrel']);
    for (const type of ['flight:crash', 'hook:hurt', 'hook:lifted', 'ferry:stone', 'ferry:short'])
      expect(happened(whole, type)).toEqual([]);
    // She may settle on her stones, and that is all she ever touches.
    expect(happened(whole, 'hook:struck').filter((e) => Number(e.data['speed']) > 1)).toEqual([]);
    const said = lines(whole);
    for (const line of [
      ...['offer.4', 'take', 'board', 'bar', 'climbs', 'ring', 'hooked', 'off', 'river', 'asked'],
      ...['waited', 'two', 'near', 'caught', 'cross', 'throws', 'fast', 'up', 'meets.5', 'paid'],
    ].map((l) => `ferry.${l}`))
      expect(said.filter((l) => l === line)).toHaveLength(1);
    expect(said.filter((l) => /^ferry\..*(again|full|loose|short|torn|dropped)/.test(l))).toEqual([]);
  });

  it('carries him all the way, and nobody walks on water', () => {
    expect(strays).toBeLessThan(3.2);
    expect(wades).toBeLessThan(0.1);
  });

  it('hangs a rope across afterwards, and both of them are home again', async () => {
    const { world } = await from('home');
    expect(goes(world)).toBe(true);
    expect(ropes(world)).toEqual(BOTH);
    expect(far(boat(world).body.p, moored('sorrel'))).toBeLessThan(0.8);
    for (const who of [OLEG, LUKA]) expect(person(world, who)).toMatchObject({ busy: null, aboard: null });
  });

  it('lets her ramp down where she lies, and shows what is in her', async () => {
    const at = async (name: string) => {
      const { world } = await from(name);
      const { line, parts } = look(world, boat(world).entity);
      const turns = ['ferry-bow', 'ferry-stern'].map(
        (end) => Number((parts?.[end]?.turn ?? 0).toFixed(1)) + 0,
      );
      const shown = ['bridle', 'coil', 'bucket', 'stone'].filter((of) => parts?.[`ferry-${of}`]?.shown);
      return { line, turns, shown };
    };
    // He has the other rope still to bring. A man who bails has the bucket, and the rope for Teasel lies where he sat.
    expect(await at('aboard')).toEqual({ line: true, turns: [0, 0], shown: ['bridle', 'bucket', 'stone'] });
    expect((await at('tow')).shown).toContain('coil');
    expect(await at('up')).toEqual({ line: false, turns: [0, 0], shown: ['bucket', 'stone'] });
    // Oleg has just gone ashore at Teasel, and in the evening she is at Sorrel again.
    expect((await at('meets')).turns).toEqual([-1.9, 0]);
    expect((await at('home')).turns).toEqual([0, 1.9]);
  });

  it('lets them go over by turns in the evenings, whether anybody looks or not', async () => {
    const { sim, world, log } = await from('home');
    daysLater(sim, 1, 16.2);
    const who: unknown[] = [];
    for (const near of [true, false]) {
      const day = dayOf(world);
      if (near) parkAt(sim, shore('sorrel').x + 60, shore('sorrel').z + 40);
      else parkAt(sim, -880, 1080);
      pass(sim, 1400, () => world.state(Ferry).visit !== null);
      who.push(world.state(Ferry).visit?.who);
      pass(sim, 900, () => (watch(world), world.state(Ferry).visit === null));
      expect(dayOf(world)).toBe(day);
      expect(hourOf(world)).toBeLessThan(21);
      if (near) daysLater(sim, 1, 16.2);
    }
    expect(who).toEqual([LUKA, OLEG]);
    expect(happened(log, 'ferry:lands')).toHaveLength(4);
    expect(happened(log, 'ferry:meets').map((e) => e.data['first'])).toEqual([false, false]);
    expect(wades).toBeLessThan(0.1);
  }, 120_000);

  it('is too far for somebody with a rope over his shoulder from the wrong end of the stones', async () => {
    const { sim, world, log } = await from('aboard');
    parkAt(sim, 707, -588);
    pass(sim, 6);
    expect(happened(log, 'ferry:short')).toHaveLength(1);
    expect(lines(log)).toContain('ferry.short');
    expect(objective(world)?.text).toBe('ferry.goal.short');
    expect(person(world, OLEG).aboard).not.toBeNull();
    parkAt(sim, STONES.by.x, STONES.by.z);
    pass(sim, 60, () => stage(world) === 'hook');
    expect(stage(world)).toBe('hook');
  });

  it('lies to a stone when she comes off the line, and is hooked on again', async () => {
    const { sim, world, log } = await from('tow');
    pass(sim, 1);
    play(sim, () => world.time > 0 && boat(world).body.p.x > 800, 60);
    letGo(sim);
    pass(sim, 45);
    const at = { ...boat(world).body.p };
    expect(happened(log, 'ferry:stone')).toHaveLength(1);
    expect(stage(world)).toBe('hook');
    pass(sim, 20);
    expect(far(boat(world).body.p, at)).toBeLessThan(1.5);
    play(sim, () => stage(world) === 'cross', 400);
    expect(lines(log)).toContain('ferry.hooked.again');
  }, 60_000);

  it('swims even when she is full, and he bails her out', async () => {
    const { sim, world, log } = await from('tow');
    play(sim, () => boat(world).body.p.x > 800, 60);
    world.need(boat(world).entity, Afloat).aboard = 2600;
    sim.advance(0.5);
    expect(stage(world)).toBe('tow');
    expect(objective(world)?.text).toBe('ferry.goal.full');
    letGo(sim);
    pass(sim, 20);
    const { p } = boat(world).body;
    expect(p.y).toBeGreaterThan(LEVEL - 4);
    pass(sim, 260, () => world.need(boat(world).entity, Afloat).aboard < 20);
    expect(world.need(boat(world).entity, Afloat).aboard).toBeLessThan(20);
    expect(lines(log)).toContain('ferry.full');
  }, 60_000);

  it('goes back to where she was when it comes to nothing, once nobody looks', async () => {
    const { sim, world, log } = await from('tow');
    play(sim, () => boat(world).body.p.x > 800, 60);
    sim.send('jobs:drop', {});
    pass(sim, 6);
    expect(lines(log)).toContain('ferry.dropped');
    expect(person(world, OLEG).deck).toBeDefined();
    sim.send('hook:free', {});
    parkAt(sim, -880, 1080);
    pass(sim, 8);
    expect(far(boat(world).body.p, STONES)).toBeLessThan(0.5);
    expect(world.state(Ferry)).toMatchObject({ at: 'stones', his: { does: 'waits' }, up: null });
    for (const who of [OLEG, LUKA]) {
      expect(person(world, who).busy).toBeNull();
      expect(person(world, who).deck).toBeUndefined();
    }
    daysLater(sim, 1, 8.9);
    play(sim, () => stage(world) === 'bar', 300);
  }, 60_000);

  it('has its rope cut by whoever flies too low, and spliced in the morning', async () => {
    const { sim, world, log } = await from('home');
    const [a, b] = [postAt('sorrel'), postAt('teasel')];
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    const up = Math.atan2(b.z - a.z, b.x - a.x);
    hoverAt(sim, x - Math.sin(up) * 30, z + Math.cos(up) * 30, 0.9, up, 16);
    pass(sim, 4, () => happened(log, 'telegraph:cut').length > 0);
    expect(happened(log, 'telegraph:cut')[0]!.data).toMatchObject({ id: ropeId('teasel'), rope: true });
    expect(ropes(world)).toEqual([]);
    sim.send('player:recover', {});
    pass(sim, 8);
    daysLater(sim, 1, 9);
    pass(sim, 1);
    expect(ropes(world), 'nobody splices while you look').toEqual([]);
    parkAt(sim, 707, -588);
    pass(sim, 3);
    expect(ropes(world)).toEqual(BOTH);
    expect(lines(log)).toContain('ferry.torn');
    expect(lines(log).filter((l) => l.startsWith('dagny.wires'))).toEqual([]);
  }, 60_000);

  it('says the same after a save, wherever they are', async () => {
    for (const name of saved.keys()) {
      const { sim } = await from(name);
      const again = JSON.parse(JSON.stringify(sim.save())) as SaveData;
      expect(again, name).toEqual(saved.get(name));
      const other = (await from(name)).sim;
      for (const s of [sim, other]) pass(s, 5);
      expect(other.save(), name).toEqual(sim.save());
    }
  }, 60_000);
});
