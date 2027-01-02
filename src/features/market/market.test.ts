/** Peaches, spoons, cheese and cloth, one bell at ten, and somebody who has never sat in the helicopter. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { comesNext, nextUp, storySoFar } from '#app/debug/story.ts';
import { Arnica } from '#features/arnica/api.ts';
import { Hold } from '#features/cargo/api.ts';
import { Clock, hourOf } from '#features/clock/api.ts';
import { Ferry } from '#features/ferry/api.ts';
import { Ground } from '#features/ground/api.ts';
import { finished, Jobs, objective, quiet } from '#features/jobs/api.ts';
import { ROAD } from '#features/narrows/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { AGAIN, atTable, GOODS, MARKET, Market, pilesOn, SHE, tableAt, TOWN, WARES, YLVA } from './api.ts';
import { marketJob } from './job.ts';
import { dataOf, standing } from './stalls.ts';
import { spilled, SPILLS } from './view/spill.ts';

const DONE = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', 'casper.home'],
  ...['bicycle', 'oil-sorrel', 'arnica.basket'],
];
let features: SimFeature[];
/** The game as it was whenever something else was wanted, on one whole morning. */
const saved = new Map<string, SaveData>();
let whole: {
  log: readonly Happened[];
  heard: string[];
  slip: { text: string; amount: number }[];
  /** Who stood at each table when the bell rang. */
  sellers: Partial<Record<string, string>>;
  /** How low Ylva ever was, and how far from the road's middle. */
  low: number;
};

const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
const wait = (sim: Simulation, seconds: number, done?: () => boolean): void => {
  for (let i = 0; i < seconds * 10 && done?.() !== true; i++) sim.advance(0.1);
};
const until = (sim: Simulation, seconds: number, done: () => boolean): void => {
  wait(sim, seconds, done);
  expect(done()).toBe(true);
};
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
const person = ({ world }: Simulation, who: string): PersonData => findPerson(world, who)!;
const stage = (world: World): string | undefined => world.state(Jobs).active?.stage;
const lines = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => String(e.data['line']));
const slipOf = (log: readonly Happened[]): { text: string; amount: number }[] =>
  (log.findLast((e) => e.type === 'jobs:paid')!.data as never as { slip: { lines: [] } }).slip.lines;
const land = (sim: Simulation, place: string): void => {
  const { x, z } = sim.world.define(PLACES, place);
  parkAt(sim, x, z);
};
const leave = (sim: Simulation, place: string, off = 700): void => {
  const { x, z } = sim.world.define(PLACES, place);
  hoverAt(sim, x + off, z, 70, 1.5, 20);
};
/** The clock goes on without anybody going home. */
const late = ({ world }: Simulation, hour: number): void => {
  world.state(Talk).later = [];
  const clock = world.state(Clock);
  clock.hours += hour - hourOf(world);
};

/** A clear morning on which everybody has something to sell. */
const morning = async (about: string = MARKET): Promise<Simulation> => {
  const sim = await startSim(features);
  const { world } = sim;
  storySoFar(sim, 6.6, DONE);
  for (const id of ['arnica.radio', 'casper.told', 'loaf.cold'])
    world.state(Talk).told[id] = { at: world.time };
  nextUp(sim, about);
  sim.send('fog:hold', { deep: 0 });
  sim.send('showers:none', { none: true });
  sim.advance(0.5);
  quiet(world, 5);
  return sim;
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await morning();
  const { world } = sim;
  comesNext(sim, 'market');
  const ear = await Ear.on(sim);
  const log = follow(sim);
  const pilot = new Autopilot(byCommand(sim));
  const y = person(sim, YLVA);
  let sellers = {};
  let low = Infinity;
  let now: string | undefined;
  while (!finished(MARKET)(world)) {
    if (world.time > 900) throw new Error(`Nothing after all that time but ${stage(world)}`);
    pilot.work();
    sim.advance(0.05);
    ear.frame(0.05);
    const s = world.state(Market);
    if ('y' in y && typeof y.y === 'number') low = Math.min(low, y.y);
    const next = world.state(Jobs).active && objective(world)?.text + (s.hers.does === 'post' ? '' : ' hers');
    if (!next || next === now) continue;
    now = next;
    const key = `${stage(world)} ${next}`;
    if (stage(world) === 'market' && !saved.has('market')) sellers = { ...s.sells };
    if (!saved.has(stage(world)!)) keep(sim, stage(world)!);
    if (!saved.has(key)) keep(sim, key);
  }
  const slip = slipOf(log);
  sim.send('jobs:read', {});
  wait(sim, 30);
  keep(sim, 'over');
  whole = {
    log: [...log],
    heard: ear.heard.filter((h) => h.read > 0.7).map((h) => h.id),
    slip,
    sellers,
    low,
  };
}, 300_000);

describe('a market', () => {
  it('has four tables by the time the bell rings, and somebody behind each', () => {
    const { log, sellers } = whole;
    const stood = log.filter((e) => e.type === 'market:stands');
    const rang = log.findIndex((e) => e.type === 'sorrel:rings');
    expect(stood.map((e) => e.data['ware']).toSorted()).toEqual(WARES.toSorted());
    expect(log.indexOf(stood.at(-1)!)).toBeLessThan(rang);
    expect(log.find((e) => e.type === 'market:opens')!.data).toEqual({ count: 4, early: true });
    expect(Object.keys(sellers)).toHaveLength(4);
    expect(new Set(Object.values(sellers)).size).toBe(4);
    expect(sellers['peaches']).toBe(SHE);
  });

  it('pays for her peaches and for every other table', () => {
    expect(whole.slip).toEqual([
      expect.objectContaining({ text: 'market.slip.peaches', amount: 90 }),
      expect.objectContaining({ text: 'market.slip.stalls', amount: 90 }),
    ]);
  });

  it('sells out while you stand there, one pile after the other', async () => {
    const sold = whole.log.filter((e) => e.type === 'market:sold');
    for (const ware of WARES)
      expect(sold.filter((e) => e.data['ware'] === ware).map((e) => e.data['left'])).toEqual([2, 1, 0]);
    expect(new Set(sold.map((e) => e.time)).size).toBeGreaterThan(8);
    const sim = await from('market');
    const { world } = sim;
    expect(WARES.map((ware) => pilesOn(world, ware))).toEqual([3, 3, 3, 3]);
    until(sim, 180, () => world.state(Market).over);
    expect(WARES.map((ware) => pilesOn(world, ware))).toEqual([0, 0, 0, 0]);
  });

  it('has people before the tables, and nobody in anybody else', async () => {
    const sim = await from('market');
    const { world } = sim;
    const s = world.state(Market);
    const seen = new Set<string>();
    wait(sim, 30);
    for (let i = 0; i < 60; i++) {
      wait(sim, 1);
      const there = ['tilda', 'oleg', 'yara', 'ottilie', 'hedda', 'casper', SHE].map((who) =>
        person(sim, who),
      );
      for (const p of there) {
        if (Object.values(s.sells).includes(p.who) || p.way.length > 0) continue;
        if (WARES.some((ware) => far(p, tableAt(world, ware)) < 1.5)) seen.add(p.who);
        for (const q of there)
          if (q.who < p.who && q.way.length === 0)
            expect(far(p, q), `${p.who} and ${q.who}`).toBeGreaterThan(0.35);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('is heard from the first word to the last, without a contradiction on the way', () => {
    const { heard } = whole;
    for (const id of ['call.1', 'sits', 'up', 'minds', 'ylva', 'spoons', 'given.1', 'given.2', 'smudge'])
      expect(heard, id).toContain(`market.${id}`);
    for (const id of ['people', 'first', 'opens.early', 'name', 'wool', 'wool.bought', 'over', 'tied'])
      expect(heard, id).toContain(`market.${id}`);
    // She sits beside you, so nobody sends her anything and she gives no orders from the camp.
    expect(heard.filter((id) => id.startsWith('loaf.') || id.startsWith('table.'))).toEqual([]);
  });

  it('lets everybody go afterwards, and the tables are gone when you come back', async () => {
    const sim = await from('over');
    const { world } = sim;
    for (const who of [SHE, YLVA, 'casper', 'hedda', 'ottilie']) {
      const p = person(sim, who);
      expect([who, p.busy === 'market', p.holds?.kind ?? null]).toEqual([who, false, null]);
    }
    expect(far(person(sim, SHE), world.define(PLACES, 'larkspur'))).toBeLessThan(60);
    expect(world.state(Market)).toMatchObject({ out: false, stands: {}, bell: null, held: 1, wool: 'tied' });
  });
});

describe('what is missing', () => {
  it('does not hold up the bell, and can still come after it for half the money', async () => {
    const sim = await from('round');
    const { world } = sim;
    const log = follow(sim);
    land(sim, TOWN);
    late(sim, 9.45);
    until(sim, 60, () => world.state(Market).stands.peaches !== undefined);
    expect(world.state(Market).bell).toBeNull();
    until(sim, 120, () => world.state(Market).bell !== null);
    expect(hourOf(world)).toBeCloseTo(10, 1);
    expect(log.find((e) => e.type === 'market:opens')!.data).toEqual({ count: 1, early: false });
    // Only now somebody goes for the cheese.
    land(sim, 'arnica');
    const { cheese } = dataOf(world.state(Jobs).active!);
    until(sim, 60, () => world.need(playerAt(world)!.entity, Hold).crates.some((c) => c.id === cheese));
    land(sim, TOWN);
    until(sim, 90, () => world.state(Market).stands.cheese !== undefined);
    until(sim, 300, () => stage(world) === 'back');
    until(sim, 40, () => stage(world) === 'home');
    land(sim, 'larkspur');
    until(sim, 40, () => finished(MARKET)(world));
    expect(slipOf(log)).toEqual([
      expect.objectContaining({ text: 'market.slip.peaches', amount: 90 }),
      expect.objectContaining({ text: 'market.slip.late', amount: 15 }),
    ]);
    expect(lines(log)).toContain('market.empty');
  });

  it('is everything, if nobody ever comes: then the peaches have had a flight', async () => {
    const sim = await from('round');
    const { world } = sim;
    const log = follow(sim);
    leave(sim, 'larkspur');
    late(sim, 11.58);
    until(sim, 40, () => stage(world) === 'home');
    wait(sim, 6);
    expect(lines(log).some((id) => id.startsWith('market.over.none.'))).toBe(true);
    land(sim, 'larkspur');
    until(sim, 40, () => finished(MARKET)(world));
    expect(slipOf(log)).toEqual([expect.objectContaining({ text: 'market.slip.none', amount: 0 })]);
    expect(world.state(Market).held).toBe(0);
  });

  it('walks over by itself once Runa lives in the town and there is a ferry', async () => {
    const sim = await morning();
    const { world } = sim;
    world.state(Arnica).closed = true;
    world.state(Ferry).up = world.time;
    const job = marketJob.make(world)!;
    expect(dataOf(job as never)).toMatchObject({ fetch: ['peaches', 'carved'], there: ['cloth', 'cheese'] });
  });
});

describe('what goes wrong', () => {
  it('is a rotor over the tables, which clears them', async () => {
    const sim = await from('market');
    const { world } = sim;
    const log = follow(sim);
    const { x, z } = tableAt(world, 'carved');
    hoverAt(sim, x, z, 6, 1.5, 0);
    wait(sim, 3);
    const gone = log.filter((e) => e.type === 'market:blown').map((e) => e.data['ware']);
    expect(gone).toContain('carved');
    expect(pilesOn(world, 'carved')).toBe(0);
    expect(lines(log).some((id) => id.startsWith('market.blown.'))).toBe(true);
    const slip = marketJob.slip(world, world.state(Jobs).active!);
    expect(slip).toContainEqual(
      expect.objectContaining({ text: 'market.slip.blown', amount: -10 * gone.length }),
    );
  });

  it('leaves everything in the grass, not in the air and not in a heap', async () => {
    const { world } = await from('market');
    const ground = world.use(Ground);
    for (const ware of WARES) {
      const table = tableAt(world, ware);
      const all = Array.from({ length: SPILLS[ware] }, (_, i) => i);
      const lie = all.map((i) => spilled(world, ware, i, 60));
      for (const o of lie) {
        expect(o.y).toBeCloseTo(ground.height(o.x, o.z), 3);
        expect(far(o, table)).toBeLessThan(8);
      }
      expect(Math.max(...lie.map((o) => far(o, lie[0]!)))).toBeGreaterThan(1.2);
      // It starts on the table, and nothing jumps on the way.
      for (const i of all)
        for (let t = 0; t < 4; t += 0.02) {
          const [a, b] = [spilled(world, ware, i, t), spilled(world, ware, i, t + 0.02)];
          if (t === 0) expect(a.y).toBeGreaterThan(ground.height(table.x, table.z) + 0.6);
          expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(0.2);
        }
    }
  });

  it('is not a table one can fly through, as long as there are any', async () => {
    const sim = await from('market');
    const { world } = sim;
    const { x, z } = world.define(PLACES, TOWN);
    expect(standing(world, x, z)).toHaveLength(7);
    expect(standing(world, x + 300, z)).toEqual([]);
    world.state(Market).out = false;
    expect(standing(world, x, z)).toEqual([]);
  });

  it('is not a helicopter on the pad, or one that comes and goes', async () => {
    const sim = await from('market');
    const log = follow(sim);
    const pilot = new Autopilot(byCommand(sim));
    const { x, z } = sim.world.define(PLACES, 'arnica');
    pilot.goal = { x, z, land: false };
    for (let i = 0; i < 400; i++) {
      pilot.fly();
      sim.advance(0.05);
    }
    expect(far(playerAt(sim.world)!, sim.world.define(PLACES, TOWN))).toBeGreaterThan(150);
    expect(log.filter((e) => e.type === 'market:blown')).toEqual([]);
  });

  it('is a crash with her aboard: she is at the camp again when you are', async () => {
    const sim = await from('round');
    const { world } = sim;
    const log = follow(sim);
    const { x, z } = world.define(PLACES, 'larkspur');
    hoverAt(sim, x + 300, z, 3, 1.5, 30);
    until(sim, 30, () => log.some((e) => e.type === 'jobs:failed'));
    wait(sim, 3);
    sim.send('player:recover', {});
    until(sim, 20, () => log.some((e) => e.type === 'player:ready'));
    until(sim, 20, () => person(sim, SHE).busy !== 'market');
    expect(person(sim, SHE).aboard).toBeNull();
    expect(far(person(sim, SHE), world.define(PLACES, 'larkspur'))).toBeLessThan(60);
  });

  it('is somebody who leaves her there: she walks', async () => {
    const sim = await from('market');
    const { world } = sim;
    const log = follow(sim);
    wait(sim, 5);
    sim.send('jobs:drop', {});
    wait(sim, 8);
    expect(lines(log)).toContain('market.walk');
    for (const who of ['casper', 'hedda', 'ottilie']) expect(person(sim, who).busy).not.toBe('market');
    leave(sim, TOWN, 900);
    until(sim, 20, () => far(person(sim, SHE), world.define(PLACES, 'larkspur')) < 60);
    until(sim, 5, () => person(sim, SHE).busy !== 'market');
    wait(sim, 1);
    expect(world.state(Market)).toMatchObject({ out: false, held: 0 });
  });
});

describe('Ylva', () => {
  it('stays on her road with the box, and goes back to her post', async () => {
    expect(whole.low).toBeGreaterThan(ROAD - 0.2);
    const sim = await from('over');
    const y = person(sim, YLVA);
    expect([y.holds, y.busy]).toEqual([null, null]);
    const given = whole.log.find((e) => e.type === 'market:given')!;
    const lands = whole.log.find((e) => e.type === 'flight:touchdown')!;
    expect(given.time - lands.time).toBeGreaterThan(8);
    expect(given.time - lands.time).toBeLessThan(35);
  });

  it('goes home with it if you only fly past', async () => {
    const sim = await from('round market.goal.fetch hers');
    const { world } = sim;
    wait(sim, 2);
    expect(person(sim, YLVA).holds?.kind).toBe('carved');
    land(sim, 'teasel');
    until(sim, 90, () => world.state(Market).hers.does === 'post');
    expect(person(sim, YLVA).holds).toBeNull();
    expect(dataOf(world.state(Jobs).active!).carved).toBeUndefined();
  });
});

describe('the next one', () => {
  it('comes a few days later, on a clear morning, and nobody waits for it all day', async () => {
    const sim = await morning();
    const { world } = sim;
    expect(marketJob.make(world)).toMatchObject({ about: MARKET, pay: 90, bonus: 90 });
    sim.send('fog:hold', { deep: 40 });
    sim.advance(0.5);
    expect(marketJob.make(world)).toBeUndefined();
    sim.send('fog:hold', { deep: 0 });
    sim.advance(0.5);
    late(sim, 8.1);
    expect(marketJob.make(world)).toBeUndefined();
    expect(marketJob.stands!(world, {} as never)).toBe(true);
    late(sim, 8.3);
    expect(marketJob.stands!(world, {} as never)).toBe(false);
  });

  it('is said in other words, and has the wool already', async () => {
    const sim = await morning(AGAIN);
    const { world } = sim;
    comesNext(sim, 'market');
    const log = follow(sim);
    until(sim, 20, () => world.state(Jobs).offer !== null);
    expect(world.state(Jobs).offer).toMatchObject({ about: AGAIN, title: 'market.again.title' });
    wait(sim, 6);
    expect(lines(log).some((id) => id.startsWith('market.call.again.'))).toBe(true);
  });

  it('has every table where one can walk round it', async () => {
    const { world } = await morning();
    for (const ware of WARES)
      for (const side of [1, -1] as const) {
        const at = atTable(world, ware, side);
        expect(far(at, tableAt(world, ware))).toBeGreaterThan(0.6);
        expect(GOODS[ware].sellers.length).toBeGreaterThan(0);
        for (const other of WARES)
          if (other !== ware) expect(far(at, tableAt(world, other))).toBeGreaterThan(2.5);
      }
  });
});
