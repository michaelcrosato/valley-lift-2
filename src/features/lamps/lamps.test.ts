/** The street lamps of Sorrel: lit one by one when there is oil, what they burn, and what their light is for. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { hoursAt, rushing } from '#features/clock/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { DRUM, DRUMS, OIL, rackAt, TOWN } from '#features/oil/api.ts';
import { squareAt } from '#features/oil/town.ts';
import { engage, findPerson, gapTo, indoors, isAt, litUp, type PersonData } from '#features/people/api.ts';
import { PLACES, standAt, WINDOWS } from '#features/places/api.ts';
import { letRain } from '#features/showers/api.ts';
import { inStock, putBy } from '#features/stock/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { burning, FIELD, Lamps, STREET, veryFirst } from './api.ts';
import { lampAt, watchAt } from './posts.ts';
import { sentTo } from './round.ts';

const STORY = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', 'casper.home', 'heavy.flour'];
const FULL = DRUMS * DRUM;
const ALL = STREET + FIELD;
const TOWNSFOLK = ['casper', 'hedda', 'oleg', 'yara', 'tilda'] as const;

let features: SimFeature[];
/** The first evening, from twelve minutes past five on. Three lamps burn; all of them do, and people stand by the well. */
let first: Happened[];
let half: SaveData;
let evening: SaveData;
/** What his mother did when the first lamp caught, and how many of the windows had a light on before and long after. */
let mother: { at: boolean; looks: string | null };
const windows: number[] = [];

const person = (world: World, who: string): PersonData => findPerson(world, who)!;
const oil = (world: World): number => inStock(world, TOWN, OIL);
const burns = (world: World): number => world.state(Lamps).lit.filter((f) => f !== null).length;
const light = (world: World): number => world.content(WINDOWS).get(TOWN)!(world);
const pass = (sim: Simulation, until: number): void => {
  sim.send('clock:pass', { until });
  sim.advance(0.2);
  while (rushing(sim.world)) sim.advance(0.1);
};
const until = (sim: Simulation, done: () => boolean, most: number): void => {
  for (let t = 0; !done(); t += 0.25) {
    if (t > most) throw new Error(`Nothing after ${most} s`);
    sim.advance(0.25);
  }
};
const begin = async (hour: number, kg = FULL): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, STORY);
  // The big crates came yesterday, and it rains when a test says so.
  for (const d of sim.world.state(Jobs).done)
    if (d.about === 'heavy.flour') Object.assign(d, { hour: hoursAt(sim.world) });
  sim.send('showers:none', { none: true });
  if (kg > 0) putBy(sim.world, TOWN, OIL, kg);
  return sim;
};
const from = async (save: SaveData): Promise<{ sim: Simulation; world: World; log: Happened[] }> => {
  const sim = await startSim(features, { save });
  return { sim, world: sim.world, log: follow(sim) };
};
const lamps = (log: readonly Happened[]): string[] =>
  log
    .filter((e) => e.type === 'lamps:lit')
    .map((e) => {
      const { who, lamp } = e.data as { who: string; lamp: number };
      return `${who} ${String(lamp)}`;
    });
const ofHis = Array.from({ length: STREET }, (_, i) => `casper ${String(i)}`);
const ofHers = Array.from({ length: FIELD }, (_, i) => `tilda ${String(STREET + i)}`);

beforeAll(async () => {
  features = await allFeatures();
  const sim = await begin(17.2);
  const { world } = sim;
  first = follow(sim);
  while (rushing(world)) sim.advance(0.1);
  windows.push(light(world));
  until(sim, () => burning(world) === 1, 90);
  const she = person(world, 'hedda');
  mother = { at: isAt(she, watchAt(world)), looks: she.looks };
  until(sim, () => burning(world) === 3, 60);
  half = sim.save();
  until(sim, () => burns(world) === ALL, 120);
  until(sim, () => world.state(Lamps).circle.length === 4, 150);
  windows.push(light(world));
  evening = sim.save();
}, 120_000);

describe('the first evening', () => {
  it('is lit lamp by lamp, the first one before the eyes of his mother', () => {
    expect(lamps(first).filter((l) => l.startsWith('casper'))).toEqual(ofHis);
    expect(lamps(first).filter((l) => l.startsWith('tilda'))).toEqual(ofHers);
    expect(mother).toEqual({ at: true, looks: 'casper' });
    const times = first.filter((e) => e.type === 'lamps:lit').map((e) => e.time);
    expect(times.at(-1)! - times[0]!).toBeLessThan(120);
  });

  it('does not wait for her for ever', async () => {
    const sim = await begin(17.2);
    const { world } = sim;
    sim.advance(1);
    engage(world, 'hedda', 'test');
    until(sim, () => world.state(Lamps).evenings === 1, 60);
    const filled = world.time;
    until(sim, () => burning(world) === 1, 90);
    expect(world.time - filled).toBeGreaterThan(50);
  });

  it('goes on in a saved game', async () => {
    const { sim, world, log } = await from(half);
    until(sim, () => burns(world) === ALL, 120);
    expect(lamps(log).filter((l) => l.startsWith('casper'))).toEqual(ofHis.slice(3));
    expect(oil(world)).toBe(FULL - DRUM);
    until(sim, () => world.state(Lamps).rounds.casper === undefined, 60);
    expect(person(world, 'casper')).toMatchObject({ busy: null, tool: null, hammer: null, works: null });
  });

  it('is not spoilt by a shower, nor by a helicopter that blows him away', async () => {
    const { sim, world } = await from(half);
    const { x, z } = world.define(PLACES, TOWN);
    letRain(world, { x, z, from: hoursAt(world) - 0.2, lasts: 2, vx: 0, vz: 0, wide: 700, hard: 0.9 });
    const he = person(world, 'casper');
    let furthest = 0;
    for (let i = 0; i < 40; i++) {
      const lamp = lampAt(world, burning(world));
      if (i % 2 === 0) hoverAt(sim, lamp.x, lamp.z, 7, 0);
      sim.advance(0.25);
      furthest = Math.max(furthest, Math.hypot(he.x - lamp.x, he.z - lamp.z));
    }
    expect(furthest).toBeGreaterThan(9);
    hoverAt(sim, x + 900, z, 60);
    until(sim, () => burning(world) === STREET, 200);
    expect(he.wet).toBeGreaterThan(0.5);
  });
});

describe('the oil', () => {
  it('lasts for one evening a drum, and then the street is dark again', async () => {
    const { sim, world } = await from(evening);
    for (let left = DRUMS - 1; left > 0; left--) {
      expect([oil(world), burns(world)]).toEqual([left * DRUM, ALL]);
      pass(sim, 12);
      expect(burns(world)).toBe(0);
      pass(sim, 20);
    }
    expect([oil(world), burns(world)]).toEqual([0, ALL]);
    pass(sim, 12);
    pass(sim, 20);
    sim.advance(30);
    expect([oil(world), burns(world), light(world)]).toEqual([0, 0, 0.5]);
  });

  it('burns in the street until ten, and round the field until the morning', async () => {
    const { sim, world, log } = await from(evening);
    pass(sim, 21.95);
    expect(burns(world)).toBe(ALL);
    sim.advance(36);
    expect(log.filter((e) => e.type === 'lamps:out').map((e) => (e.data as { lamp: number }).lamp)).toEqual([
      0, 1,
    ]);
    pass(sim, 23);
    expect([burning(world), burns(world)]).toEqual([0, FIELD]);
    pass(sim, 5.5);
    expect(burns(world)).toBe(FIELD);
    pass(sim, 7.5);
    expect(burns(world)).toBe(0);
  });

  it('is only filled in once when hours go by while he is on his way', async () => {
    const { sim, world } = await from(half);
    pass(sim, 20);
    expect([oil(world), burns(world)]).toEqual([FULL - DRUM, ALL]);
    expect(world.state(Lamps).rounds).toEqual({});
    expect(person(world, 'casper')).toMatchObject({ busy: null, tool: null, hammer: null, works: null });
  });

  it('waits for the dusk on every later evening', async () => {
    const { sim, world } = await from(evening);
    pass(sim, 17.2);
    sim.advance(10);
    expect([oil(world), world.state(Lamps).rounds]).toEqual([FULL - DRUM, {}]);
    // Nobody has to be there for it any more, nor to be quiet, not even while he fills his can.
    let fuss = false;
    until(
      sim,
      () => {
        fuss ||= veryFirst(world) || sentTo(world, person(world, 'hedda')) !== undefined;
        return burning(world) === STREET;
      },
      200,
    );
    expect(world.state(Lamps).evenings).toBe(2);
    expect(fuss).toBe(false);
  });
});

describe('the lamps', () => {
  it('stand clear of the helicopter, of the net, of the drums on their way, of walls, and of everybody who waits', async () => {
    const { world } = await from(evening);
    const town = world.define(PLACES, TOWN);
    const cloth = squareAt(world);
    const ramp = fromSite(rackAt(world), 0, -3.3);
    for (let lamp = 0; lamp < ALL; lamp++) {
      const at = lampAt(world, lamp);
      const off = Math.hypot(at.x - town.x, at.z - town.z);
      // The disc of one that has landed five metres beside the middle. Those on stakes end below it.
      expect(off).toBeGreaterThan(lamp < STREET ? 6.9 + 5 + 1.5 : 1.5 + 5 + 1.5);
      expect(Math.hypot(at.x - cloth.x, at.z - cloth.z)).toBeGreaterThan(4.5);
      // A drum is not quite a metre long, and somebody walks behind it.
      for (let t = 0; t <= 1; t += 0.05) {
        const [x, z] = [cloth.x + t * (ramp.x - cloth.x), cloth.z + t * (ramp.z - cloth.z)];
        expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(1.5);
      }
      for (const s of town.solids!)
        expect(gapTo({ ...standAt(town, s), wide: s.size[0], long: s.size[2] }, at)).toBeGreaterThan(0.4);
      for (const s of Object.values(town.spots!)) {
        const q = standAt(town, s);
        expect(Math.hypot(at.x - q.x, at.z - q.z)).toBeGreaterThan(0.5);
      }
    }
  });

  it('light the way home, and the windows', async () => {
    const { world } = await from(evening);
    expect(litUp(world, person(world, 'oleg'))).toBe(true);
    expect(windows[0]).toBe(0.5);
    expect(windows[1]).toBeGreaterThan(0.95);
  });
});

describe('an evening in Sorrel', () => {
  it('is spent by the well, where one talks and the others look at them', async () => {
    const { sim, world } = await from(evening);
    const four = TOWNSFOLK.slice(0, 4);
    let talks = 0;
    for (let t = 0; t < 24; t++) {
      sim.advance(1);
      for (const who of four) expect(four).toContain(person(world, who).looks);
      const loud = four.filter((who) => (person(world, who).chats ?? 0) > world.time);
      expect(loud.length).toBeLessThan(2);
      talks += loud.length;
    }
    expect(talks).toBeGreaterThan(6);
    // Whoever comes flying is met, and then nobody looks at somebody who is not there any more.
    const { x, z } = world.define(PLACES, TOWN);
    for (let t = 0; t < 40; t++) {
      hoverAt(sim, x + 60, z - 60, 40);
      sim.advance(0.5);
    }
    expect(world.state(Lamps).circle).toEqual([]);
    for (const who of four) expect(person(world, who).looks).toBeNull();
  });

  it('has somebody go round and count them', async () => {
    const { sim, world, log } = await from(evening);
    /** Metres from the lamp at which she stood when she raised her arm to it. */
    const raised: number[] = [];
    let arm = false;
    until(
      sim,
      () => {
        const she = person(world, 'tilda');
        if (she.hand !== null && !arm)
          raised.push(
            Math.hypot(she.x - lampAt(world, raised.length).x, she.z - lampAt(world, raised.length).z),
          );
        arm = she.hand !== null;
        return log.some((e) => e.type === 'lamps:counted');
      },
      150,
    );
    expect(raised).toHaveLength(STREET);
    expect(Math.max(...raised)).toBeLessThan(1.8);
    expect(log.find((e) => e.type === 'lamps:counted')!.data).toEqual({ count: STREET, evenings: 1 });
    sim.advance(60);
    expect(log.filter((e) => e.type === 'lamps:counted')).toHaveLength(1);
  });

  it('is spent in one kitchen without oil, but for the good night on the radio', async () => {
    const sim = await begin(18.6, 0);
    const { world } = sim;
    const log = follow(sim);
    const says = (): boolean => log.some((e) => e.data['line'] === 'lamps.dark');
    // Nobody says that they are all in there before they are.
    world.emit('clock:struck', { hour: 19 });
    until(sim, () => TOWNSFOLK.every((who) => indoors(world, person(world, who))), 90);
    sim.advance(21);
    expect(says()).toBe(false);
    world.emit('clock:struck', { hour: 19 });
    sim.advance(21);
    expect(says()).toBe(true);
    expect([light(world), litUp(world, person(world, 'oleg'))]).toEqual([0.5, false]);
    pass(sim, 19.6);
    until(sim, () => log.some((e) => JSON.stringify(e.data).includes('sorrel.goodnight')), 100);
    const town = world.define(PLACES, TOWN);
    const radio = standAt(town, town.spots!['shop-side']!);
    const she = person(world, 'tilda');
    expect(Math.hypot(she.x - radio.x, she.z - radio.z)).toBeLessThan(0.3);
    expect(indoors(world, person(world, 'oleg'))).toBe(true);
  });
});
