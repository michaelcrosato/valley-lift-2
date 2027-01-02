/** Glass for Sorrel: panes that have to get there whole, and the people who put them into its boarded windows. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { nextUp, storySoFar } from '#app/debug/story.ts';
import { depot } from '#features/cargo/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { FOOTING } from '#features/larkspur/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import {
  engage,
  findPerson,
  gapTo,
  indoors,
  letGo,
  wayTo,
  type PersonData,
  type Wall,
} from '#features/people/api.ts';
import { Body, Physics } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { GLAZING } from '#features/sorrel/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { CRATES, Glass, GLASS, HOLDS, LOADS, stacked, TOWN } from './api.ts';
import { stack } from './stack.ts';
import { aside, before, far, panes, seenFrom, WINDOWS, windowAt } from './windows.ts';
import { DAY, PANE } from './work.ts';

const STORY = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap'],
  ...['casper.home', 'bicycle', 'heavy.flour', 'oil-sorrel', 'sorrel.shelves'],
];

/** So many hours ago, when it is nine in the morning. */
const AGO = 20;

let features: SimFeature[];
/** The first load is on its way; the first pane is in his arms; and it is all paid for, with one of them in its window. */
let flying: SaveData;
let carrying: SaveData;
let given: SaveData;
let whole: Happened[];
/** How fast he got with a pane in his arms, and how near one of them came to a wall out of doors. */
let fastest = 0;
let nearest = Infinity;
/** Whether every pane was always somewhere, and never in two places. */
let adds = true;
/** Where Tilda was when she saw you. */
let looked: { readonly away: number; readonly hidden: boolean } | undefined;

const person = (world: World, who: string): PersonData => findPerson(world, who)!;
const carries = (world: World): boolean => person(world, 'casper').holds?.kind === PANE;
const lines = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => (e.data as { line: string }).line);
const walls = (world: World): Wall[] => {
  const place = world.define(PLACES, TOWN);
  return place.solids!.map((b) => ({ ...standAt(place, b), wide: b.size[0], long: b.size[2] }));
};
const gap = (all: readonly Wall[], p: { x: number; z: number }): number =>
  Math.min(...all.map((w) => gapTo(w, p)));

const begin = async (hour: number, done: readonly string[] = STORY): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, done);
  // All that came yesterday.
  for (const d of sim.world.state(Jobs).done)
    if (['heavy.flour', 'sorrel.shelves', ...LOADS].includes(d.about))
      Object.assign(d, { hour: hoursAt(sim.world) + hour - 9 - AGO });
  return sim;
};
const from = async (save: SaveData): Promise<{ sim: Simulation; world: World; log: Happened[] }> => {
  const sim = await startSim(features, { save });
  return { sim, world: sim.world, log: follow(sim) };
};
const goHome = (sim: Simulation): void => {
  const pad = sim.world.define(PLACES, 'larkspur');
  parkAt(sim, pad.x, pad.z, pad.heading);
};
const sleep = (sim: Simulation, until: number): void => {
  sim.send('clock:pass', { until });
  sim.advance(10);
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await begin(9.2);
  const { world } = sim;
  nextUp(sim, LOADS[0]!);
  whole = follow(sim);
  const all = walls(world);
  const s = world.state(Glass);
  sim.listen((e) => {
    if (e.type !== 'glass:looks') return;
    const place = world.define(PLACES, TOWN);
    const tilda = person(world, 'tilda');
    looked = { away: far(tilda, standAt(place, place.spots!.desk!)), hidden: indoors(world, tilda) };
  });
  const last: Record<string, { x: number; z: number }> = {};
  const watching = (done: () => boolean) => (): boolean => {
    adds &&= s.glass + panes(world) + (carries(world) ? 1 : 0) === s.came;
    for (const who of ['casper', 'yara']) {
      const p = person(world, who);
      const was = last[who];
      if (who === 'casper' && carries(world) && was) fastest = Math.max(fastest, far(p, was) / 0.05);
      last[who] = { x: p.x, z: p.z };
      if (s.hands[who] && p.busy === null) nearest = Math.min(nearest, gap(all, p));
    }
    return done();
  };
  const high = (): number => playerCraft(world)!.craft.read.height;
  play(sim, () => world.state(Jobs).active?.stage === 'fly' && high() > 25, 120);
  flying = sim.save();
  play(
    sim,
    watching(() => carries(world) && s.hands.casper?.does === 'brings'),
    200,
  );
  carrying = sim.save();
  play(
    sim,
    watching(() => world.state(Jobs).slip !== null),
    90,
  );
  // One stays to see it.
  for (const enough = watching(() => s.looked && s.look === null); !enough();) sim.advance(0.05);
  given = sim.save();
}, 240_000);

describe('glass for Sorrel', () => {
  it('is paid for by the pane, and what is whole goes into the windows', () => {
    const arrived = CRATES * HOLDS - whole.filter((e) => e.type === 'cargo:broken').length;
    const paid = whole.find((e) => e.type === 'jobs:paid')!.data as { slip: { total: number } };
    expect(arrived).toBeGreaterThan(CRATES * HOLDS * 0.7);
    expect(paid.slip.total).toBe(100 + 16 * arrived + (arrived === CRATES * HOLDS ? 60 : 0));
    expect(whole.some((e) => e.type === 'flight:crash')).toBe(false);
    expect(adds).toBe(true);
    const said = lines(whole);
    for (const line of ['glass.call.1', 'glass.take', 'glass.loaded', 'glass.rattle', 'glass.one'])
      expect(said).toContain(line);
  });

  it('is carried slowly, and round whatever stands in the way', () => {
    expect(fastest).toBeGreaterThan(0.8);
    expect(fastest).toBeLessThan(1.2);
    expect(nearest).toBeGreaterThan(0.1);
  });

  it('lets Tilda look out of the first of them, once', async () => {
    expect(looked!.away).toBeLessThan(0.3);
    expect(looked!.hidden).toBe(false);
    expect(whole.filter((e) => e.type === 'glass:looks')).toHaveLength(1);
    // She comes out again, and is back at her window once nobody is there.
    const { sim, world } = await from(given);
    const place = world.define(PLACES, TOWN);
    const desk = standAt(place, place.spots!.desk!);
    sim.advance(25);
    expect(far(person(world, 'tilda'), desk)).toBeGreaterThan(4);
    goHome(sim);
    // There may be bread before that.
    for (let t = 0; t < 240 && far(person(world, 'tilda'), desk) > 0.3; t++) sim.advance(1);
    expect(far(person(world, 'tilda'), desk)).toBeLessThan(0.3);
  });

  it('is shielded from a rotor that comes too close, and then goes on', async () => {
    const { sim, world } = await from(carrying);
    sim.advance(6);
    const casper = person(world, 'casper');
    const { x, z } = casper;
    const over = (): void => {
      hoverAt(sim, x + 22, z - 18, 16, 0);
    };
    for (let t = 0; t < 8; t += 0.5) {
      over();
      sim.advance(0.5);
    }
    expect(far(casper, { x, z })).toBeLessThan(1.5);
    expect(carries(world)).toBe(true);
    const you = world.need(playerCraft(world)!.entity, Body).p;
    const back = casper.heading - Math.atan2(you.x - casper.x, casper.z - you.z);
    expect(Math.cos(back)).toBeLessThan(-0.9);
    const { glass } = world.state(Glass);
    goHome(sim);
    sim.advance(40);
    expect(world.state(Glass).glass).toBe(glass + 1);
  });

  it('gets in while you sleep, by day, and not a pane is lost over it', async () => {
    const { sim, world, log } = await from(given);
    const s = world.state(Glass);
    sleep(sim, 20);
    const evening = s.glass;
    expect(evening).toBeGreaterThan(4);
    expect(s.sealed).toBe(evening);
    sleep(sim, DAY[0]);
    expect(s.glass).toBe(evening);
    for (let i = 0; i < 2; i++) sleep(sim, 20 - i);
    expect(s).toMatchObject({ glass: s.came, sealed: s.came, off: s.came, hands: {} });
    expect(panes(world)).toBe(0);
    expect(log.filter((e) => e.type === 'glass:all')).toHaveLength(1);
    // And once nobody looks, the crates are gone.
    goHome(sim);
    sim.advance(4);
    expect(depot(world, TOWN).filter((c) => c.kind === GLASS)).toEqual([]);
  });

  it('loses its boards one after the other, also when he wanted to begin and is kept from it', async () => {
    const { sim, world, log } = await from(given);
    goHome(sim);
    sleep(sim, DAY[0] - 0.2);
    const s = world.state(Glass);
    s.off = s.glass;
    const first = s.glass;
    // He sets out for it, and somebody else needs him.
    s.hands = { casper: { does: 'pulls', window: first, since: null } };
    engage(world, 'casper', 'test');
    for (let t = 0; t < 120; t++) sim.advance(1);
    letGo(world, 'casper', 'test');
    for (let t = 0; t < 300; t++) sim.advance(1);
    const bare = log.flatMap((e) => (e.type === 'glass:bare' ? [(e.data as { window: number }).window] : []));
    expect(bare.length).toBeGreaterThan(2);
    expect(bare).toEqual(bare.map((_, n) => first + n));
  });

  it('is asked for once more if it does not get there', async () => {
    const { sim, world, log } = await from(flying);
    sim.send('jobs:drop', {});
    sim.advance(0.5);
    goHome(sim);
    play(sim, () => world.state(Jobs).active?.about === LOADS[0], 120);
    sim.advance(1);
    expect(lines(log).some((l) => l.startsWith('glass.call.again'))).toBe(true);
    expect(world.state(Glass)).toMatchObject({ glass: 0, came: 0 });
  });

  it('shows in the town as many windows as have got it', async () => {
    const { world } = await from(given);
    const { glass, off } = world.define(GLAZING, TOWN)(world);
    expect(glass).toBeGreaterThan(0);
    expect(off).toBeGreaterThanOrEqual(glass);
  });
});

describe('every boarded window', () => {
  it('can be got at, by somebody with a pane in their arms', async () => {
    const sim = await begin(9.2);
    sim.advance(1);
    const { world } = sim;
    const all = walls(world);
    const place = world.define(PLACES, TOWN);
    const start = standAt(place, place.freight!);
    const casper = person(world, 'casper');
    Object.assign(casper, { x: start.x + 2, z: start.z + 2 });
    for (let i = 0; i < WINDOWS; i++) {
      const spot = before(world, i);
      expect(gap(all, spot)).toBeGreaterThan(0.25);
      expect(gap(all, aside(world, i))).toBeGreaterThan(0.25);
      // They do not stand in front of the camera either.
      const seen = seenFrom(world, i)!;
      expect(gap(all, seen)).toBeGreaterThan(0.5);
      expect(far(seen, windowAt(world, i))).toBeGreaterThan(3);
      let at = { x: casper.x, z: casper.z };
      for (const to of [...wayTo(world, casper, spot), spot]) {
        const steps = Math.ceil(far(at, to) / 0.2);
        for (let k = 0; k <= steps; k++) {
          const u = steps === 0 ? 1 : k / steps;
          const p = { x: at.x + (to.x - at.x) * u, z: at.z + (to.z - at.z) * u };
          expect(gap(all, p), `on the way to window ${i}`).toBeGreaterThan(0.1);
        }
        at = to;
      }
    }
  });
});

describe('the call for it', () => {
  const first = STORY;
  const second = [...STORY, LOADS[0]!];
  it.each([
    ['in the morning', 9.2, first, LOADS[0]],
    ['not in the fog', 7.2, first, undefined],
    ['not when the day is half over', 12, first, undefined],
    ['not without somebody to carry it', 9.2, first.filter((s) => s !== 'casper.home'), undefined],
    ['again when the first load is in', 9.2, second, LOADS[1]],
    ['and for the last of it', 9.2, [...second, LOADS[1]!], LOADS[2]],
    ['and then never again', 9.2, [...second, LOADS[1]!, LOADS[2]!], undefined],
  ] as const)('comes %s', async (_, hour, done, comes) => {
    const sim = await begin(hour, done);
    const about: string[] = [];
    sim.listen((e) => {
      if (e.type === 'jobs:offered') about.push(e.data.job.about);
    });
    sim.advance(18);
    if (comes) expect(about).toEqual([comes]);
    else expect(about.filter((a) => LOADS.includes(a))).toEqual([]);
  });

  it('does not come while most of the last load still waits for its windows', async () => {
    const sim = await begin(9.2, second);
    const { world } = sim;
    const at = { ...standAt(world.define(PLACES, TOWN), { x: -8, z: 5, turn: 180 }) };
    for (const id of [901, 902])
      depot(world, TOWN).push({
        ...{ id, kind: GLASS, mass: 84, fragile: 0, condition: 1, to: TOWN, ready: true, kept: true },
        at: { ...at, x: at.x + (id - 901) * 1.2 },
      });
    sim.advance(18);
    expect(world.state(Jobs).offer?.about).not.toBe(LOADS[1]);
  });
});

describe('what is left of it at the camp', () => {
  it('gets less with every load, and stands where the tower was to be', async () => {
    const counts: number[] = [];
    for (const n of [0, 1, 2, 3]) {
      const sim = await begin(6.5, [...STORY, ...LOADS.slice(0, n)]);
      sim.advance(1);
      const { world } = sim;
      const all = stack(world);
      counts.push(all.length);
      const middle = standAt(world.define(PLACES, 'larkspur'), FOOTING);
      for (const c of all) {
        expect(far(c, middle)).toBeLessThan(2.1);
        for (const o of all) if (o !== c) expect(far(o, c)).toBeGreaterThan(0.42);
      }
      // One can fly into it, as long as it is there.
      goHome(sim);
      sim.advance(0.5);
      const at = all[0] ?? { ...middle, y: world.use(Ground).height(middle.x, middle.z) + FOOTING.high };
      expect(world.use(Physics).clear({ x: at.x, y: at.y + 0.8, z: at.z }, 0.1)).toBe(all.length === 0);
    }
    expect(counts).toEqual([12, 8, 4, 0]);
  });

  it('counts what is on its way as gone', async () => {
    const { world } = await from(flying);
    const jobs = world.state(Jobs);
    jobs.done = jobs.done.filter((d) => !LOADS.includes(d.about));
    expect(stacked(world)).toBe((LOADS.length - 1) * CRATES);
  });
});
