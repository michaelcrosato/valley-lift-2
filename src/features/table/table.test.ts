/** A table for Dagny: from what Hedda asks for it to the first supper at it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { vec3, type SaveData, type SimFeature, type Simulation, type World } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { daysLater, nextUp, storySoFar } from '#app/debug/story.ts';
import { playerCraft } from '#features/flight/api.ts';
import { addLoad, Slung } from '#features/hook/api.ts';
import { Jobs, quiet } from '#features/jobs/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import { said, Talk } from '#features/talk/api.ts';
import { Wire } from '#features/wire/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { ROUND_TABLE, Table, TABLE, type TableData } from './api.ts';
import { cratesOf, spotIn, supper, TINS, tinsUnder } from './camp.ts';
import { down, LESS, PRICE } from './job.ts';
import { far, poseNow } from './porter.ts';

const DONE = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats', 'wire-gap', 'casper.home'];
let features: SimFeature[];
const saved = new Map<string, SaveData>();

const active = (world: World): string | undefined => world.state(Jobs).active?.stage;
const table = (sim: Simulation): TableData => sim.world.state(Table);
const total = (world: World): number | undefined =>
  world.state(Jobs).done.find((d) => d.about === TABLE)?.total;
const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
const until = (sim: Simulation, seconds: number, done: () => boolean): void => {
  for (let i = 0; i < seconds * 10 && !done(); i++) sim.advance(0.1);
  expect(done()).toBe(true);
};
const wait = (sim: Simulation, seconds: number): void => {
  for (let i = 0; i < seconds * 4; i++) sim.advance(0.25);
};
const asked = (sim: Simulation): string | undefined => sim.world.state(Radio).question?.id;
const answer = (sim: Simulation, id: string): void => {
  sim.send('radio:answer', { answer: id });
  sim.advance(0.25);
};
const at = (log: readonly Happened[], type: string): number => log.find((e) => e.type === type)?.time ?? NaN;

/** At home, some days after the wire, and nobody wants anything. */
const start = async (hour = 9): Promise<Simulation> => {
  const sim = await startSim(features);
  sim.advance(1);
  storySoFar(sim, hour, DONE);
  nextUp(sim, TABLE);
  quiet(sim.world, 1e6);
  return sim;
};
const toTown = (sim: Simulation): void => {
  const { x, z } = sim.world.define(PLACES, 'sorrel');
  parkAt(sim, x, z);
};
const toCamp = (sim: Simulation): void => {
  const { x, z } = sim.world.define(PLACES, HOME);
  parkAt(sim, x, z);
};
/** As the job says, with the same four controls as anybody, and no faster than this. */
const flies = (sim: Simulation, cruise: number, done: () => boolean, most: number): void => {
  const pilot = new Autopilot(byCommand(sim));
  pilot.cruise = cruise;
  for (let i = 0; i < most * 20 && !done(); i++) {
    pilot.work();
    sim.advance(0.05);
  }
  expect(done()).toBe(true);
};
/** It is yours, stands beside the pad in the camp with its ropes on, and you are there. */
const inCamp = async (leg = true): Promise<Simulation> => {
  const sim = await start();
  const { world } = sim;
  sim.advance(3);
  const s = table(sim);
  const { x, z } = down(world);
  const y = playerCraft(world)!.craft.read.landed
    ? world.need(playerCraft(world)!.entity, Body).p.y - 1.6
    : 0;
  Object.assign(s, { at: 'slung', stood: null, owner: 'you', leg });
  s.load = addLoad(world, ROUND_TABLE, vec3(x, y, z), 0.4);
  return sim;
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await start();
  sim.advance(3);
  toTown(sim);
  until(sim, 20, () => asked(sim) === 'table.offer');
  keep(sim, 'offer');
  answer(sim, 'take');
  until(sim, 60, () => active(sim.world) === 'fly');
  keep(sim, 'fly');
}, 60_000);

describe('Hedda has a table', () => {
  it('and only after she has heard what Dagny eats off', async () => {
    const sim = await start();
    delete sim.world.state(Talk).told['wire.table'];
    sim.advance(3);
    expect(table(sim).at).toBe('none');
    toTown(sim);
    wait(sim, 20);
    expect(table(sim).at).toBe('none');
    // Nobody puts it there while you look.
    sim.world.state(Talk).told['wire.table'] = { at: sim.world.time };
    wait(sim, 5);
    expect(table(sim).at).toBe('none');
  });

  it('for whoever has the money', async () => {
    const sim = await start();
    sim.world.state(Outfit).money = PRICE - 1;
    sim.advance(3);
    expect(table(sim).at).toBe('stands');
    toTown(sim);
    wait(sim, 20);
    expect(asked(sim) ?? '').not.toMatch(/^table/);
    sim.world.state(Outfit).money = PRICE;
    until(sim, 8, () => asked(sim) === 'table.offer');
  });

  it('a hundred and seventy, and it is yours', async () => {
    const sim = await from('offer');
    const { money } = sim.world.state(Outfit);
    answer(sim, 'take');
    expect(sim.world.state(Outfit).money).toBe(money - PRICE);
    expect(sim.world.state(Outfit).ledger[0]).toMatchObject({ what: 'table.ledger', amount: -PRICE });
    expect(table(sim).owner).toBe('you');
    expect(sim.world.state(Jobs).active).toMatchObject({ about: TABLE, stage: 'fetch' });
  });

  it('comes down with the price, and then you know about the leg', async () => {
    const sim = await from('offer');
    const { money } = sim.world.state(Outfit);
    answer(sim, 'much');
    expect(sim.world.state(Outfit).money).toBe(money);
    until(sim, 12, () => asked(sim) === 'table.bolt');
    expect(table(sim).told).toBe(true);
    answer(sim, 'take');
    expect(sim.world.state(Outfit).money).toBe(money - LESS);
    expect(active(sim.world)).toBe('fetch');
  });

  it('takes a no, and asks again some other time', async () => {
    const sim = await from('offer');
    answer(sim, 'much');
    until(sim, 12, () => asked(sim) === 'table.bolt');
    answer(sim, 'no');
    wait(sim, 60);
    expect(said('table.no')(sim.world)).toBe(true);
    expect(asked(sim) ?? '').not.toMatch(/^table/);
    expect(sim.world.state(Jobs).active).toBeNull();
  });
});

describe('Casper brings it', () => {
  it('on its rim, and it never jumps', async () => {
    const sim = await from('offer');
    const { world } = sim;
    const log = follow(sim);
    answer(sim, 'take');
    const seen = new Set<string>();
    let last = poseNow(world);
    let most = 0;
    until(sim, 60, () => {
      const now = poseNow(world);
      seen.add(table(sim).at);
      if (now && last)
        most = Math.max(most, Math.hypot(now.p.x - last.p.x, now.p.y - last.p.y, now.p.z - last.p.z));
      last = now;
      return active(world) === 'fly';
    });
    expect([...seen]).toEqual(['stands', 'tips', 'rolls', 'sets', 'slung']);
    // In a tenth of a second.
    expect(most).toBeLessThan(0.2);
    // It went as far as he did, and that is what turned it.
    expect(Math.abs(table(sim).rolled)).toBeGreaterThan(4);
    expect(at(log, 'hook:hooked') - at(log, 'jobs:accepted')).toBeLessThan(45);
    expect(log.filter((e) => e.type === 'table:stands')).toHaveLength(1);
  });

  it('puts it down when you do not want it, and hangs it on when you do after all', async () => {
    const sim = await from('offer');
    const { world } = sim;
    answer(sim, 'take');
    until(sim, 30, () => table(sim).at === 'rolls');
    sim.advance(1);
    sim.send('jobs:drop', {});
    until(sim, 10, () => table(sim).at === 'stands');
    until(sim, 5, () => findPerson(world, 'casper')!.busy === null);
    expect(findPerson(world, 'casper')).toMatchObject({ hand: null, works: null });
    expect(table(sim).owner).toBe('you');
    wait(sim, 8);
    expect(said('table.dropped')(world)).toBe(true);
    // It is yours, so nobody sells it to you again. But there is a job in it.
    expect(asked(sim) ?? '').not.toMatch(/^table/);
    toCamp(sim);
    // Whatever somebody had already thought of comes first.
    world.state(Jobs).coming = null;
    quiet(world, 0);
    until(sim, 30, () => world.state(Jobs).offer?.about === TABLE);
    sim.send('jobs:accept', {});
    toTown(sim);
    until(sim, 60, () => active(world) === 'fly');
  });

  it('waits when you leave without it', async () => {
    const sim = await from('offer');
    const { world } = sim;
    answer(sim, 'take');
    until(sim, 30, () => table(sim).at === 'rolls');
    const { x, z } = world.define(PLACES, 'sorrel');
    hoverAt(sim, x + 300, z, 60, 0, 0);
    until(sim, 10, () => table(sim).at === 'stands');
    expect(active(world)).toBe('fetch');
    toTown(sim);
    until(sim, 60, () => active(world) === 'fly');
  });
});

describe('on a line', () => {
  it('gets to the camp whole when it is flown slowly', async () => {
    const sim = await from('fly');
    const { world } = sim;
    const log = follow(sim);
    // The wind comes on top of that.
    flies(sim, 17, () => total(world) !== undefined, 360);
    expect(table(sim)).toMatchObject({ leg: true, owner: 'you' });
    expect(log.find((e) => e.type === 'table:given')!.data).toEqual({ legs: 4 });
    expect(total(world)).toBe(60);
    for (const id of ['up', 'near', 'given']) expect([id, said(`table.${id}`)(world)]).toEqual([id, true]);
    expect(said('table.creaks')(world)).toBe(false);
  }, 60_000);

  it('loses the leg from the other table when it is not', async () => {
    const sim = await from('fly');
    const { world } = sim;
    const log = follow(sim);
    flies(sim, 30, () => !table(sim).leg, 200);
    expect(said('table.creaks')(world)).toBe(true);
    const { fell } = table(sim);
    expect(fell!.time).toBeCloseTo(at(log, 'table:leg'), 1);
    expect(fell!.p.y).toBeGreaterThan(30);
    keep(sim, 'three');
    flies(sim, 30, () => total(world) !== undefined, 200);
    expect(log.find((e) => e.type === 'table:given')!.data).toEqual({ legs: 3 });
    expect(total(world)).toBe(55);
    expect(said('table.given.three')(world)).toBe(true);
  }, 60_000);

  it('is gone when you let go of it on the way, and she looks for another', async () => {
    const sim = await from('fly');
    const { world } = sim;
    flies(
      sim,
      30,
      () =>
        far(
          table(sim).load ? world.need(table(sim).load!, Body).p : { x: 0, z: 0 },
          world.define(PLACES, 'sorrel'),
        ) > 500,
      90,
    );
    const log = follow(sim);
    const load = table(sim).load!;
    sim.send('hook:free', {});
    until(sim, 30, () => log.some((e) => e.type === 'table:lost'));
    sim.advance(0.2);
    expect(world.state(Jobs).active).toBeNull();
    expect(log.find((e) => e.type === 'jobs:failed')).toBeDefined();
    const s = table(sim);
    expect(s).toMatchObject({ at: 'none', load: null, owner: 'hedda', lost: 1 });
    // What is left of it lies there as long as you could see it.
    expect(world.has(load, Slung)).toBe(true);
    toCamp(sim);
    wait(sim, 4);
    expect(world.has(load, Slung)).toBe(false);
    expect(s.at).toBe('none');
    s.next = 0;
    wait(sim, 4);
    expect(s).toMatchObject({ at: 'stands', leg: true, owner: 'hedda' });
    toTown(sim);
    until(sim, 30, () => asked(sim) === 'table.offer.next');
  }, 60_000);
});

describe('Dagny', () => {
  it('gets rid of her crates, one after the other, and sits down at it', async () => {
    const sim = await inCamp();
    const { world } = sim;
    const s = table(sim);
    const log = follow(sim);
    const order: string[] = [];
    let last = poseNow(world);
    let most = 0;
    let moved = 0;
    until(sim, 150, () => {
      if (order.at(-1) !== s.hers.does) order.push(s.hers.does);
      const now = poseNow(world);
      if (now && last)
        most = Math.max(most, Math.hypot(now.p.x - last.p.x, now.p.y - last.p.y, now.p.z - last.p.z));
      last = now;
      expect(s.moved).toBeGreaterThanOrEqual(moved);
      expect(s.moved - moved).toBeLessThan(0.12);
      ({ moved } = s);
      return s.hers.does === 'done';
    });
    expect(order).toEqual(['waits', 'unties', 'clears', 'shoves', 'covers', 'brings', 'tries', 'done']);
    expect(most).toBeLessThan(0.2);
    expect(far(s.stood!, spotIn(world))).toBeLessThan(0.3);
    expect(s).toMatchObject({ at: 'stands', owner: 'dagny', crates: 'bench', moved: 2 });
    expect(world.state(Wire).top.spare).toBe(true);
    expect(log.filter((e) => e.type === 'table:laid')).toHaveLength(1);
    wait(sim, 8);
    expect(said('table.laid')(world)).toBe(true);
    expect(findPerson(world, 'dagny')).toMatchObject({ push: false, hand: null });

    // And in the evening she eats at it.
    expect(supper(world)).toBeUndefined();
    toTown(sim);
    daysLater(sim, 0, 18.2);
    const dagny = findPerson(world, 'dagny')!;
    until(sim, 60, () => dagny.rests === 'sits');
    expect(dagny.works?.does).toBe('sup');
    daysLater(sim, 0, 19.4);
    until(sim, 5, () => dagny.rests === null);
    expect(dagny.works?.does).not.toBe('sup');
  });

  it('puts seven tins under the corner that has no leg', async () => {
    const sim = await inCamp(false);
    const s = table(sim);
    const order: string[] = [];
    until(sim, 150, () => {
      if (order.at(-1) !== s.hers.does) order.push(s.hers.does);
      return s.hers.does === 'done';
    });
    expect(order).toContain('props');
    expect(tinsUnder(s, sim.world.time)).toBe(TINS);
    wait(sim, 8);
    expect(said('table.laid.three')(sim.world)).toBe(true);
  });

  it('does not go near it while you hang over it', async () => {
    const sim = await inCamp();
    const { x, z } = down(sim.world);
    hoverAt(sim, x, z, 9, 0, 0);
    wait(sim, 5);
    expect(table(sim).hers.does).toBe('waits');
  });

  it('is done with it when you come back, if you leave', async () => {
    const sim = await inCamp();
    const { world } = sim;
    until(sim, 40, () => table(sim).hers.does === 'clears');
    toTown(sim);
    sim.advance(0.5);
    expect(table(sim)).toMatchObject({ at: 'stands', crates: 'bench', moved: 2, owner: 'dagny' });
    expect(far(table(sim).stood!, spotIn(world))).toBe(0);
    expect(cratesOf(world)).toBe('bench');
  });

  it('goes on where she was after a break', async () => {
    const sim = await inCamp();
    for (const does of ['unties', 'clears', 'shoves', 'brings'] as const) {
      until(sim, 90, () => table(sim).hers.does === does);
      sim.advance(1.5);
      keep(sim, does);
    }
    for (const does of ['unties', 'clears', 'shoves', 'brings'] as const) {
      const again = await from(does);
      until(again, 150, () => table(again).hers.does === 'done');
      expect([does, table(again).crates, far(table(again).stood!, spotIn(again.world)) < 0.3]).toEqual([
        does,
        'bench',
        true,
      ]);
    }
  }, 60_000);
});
