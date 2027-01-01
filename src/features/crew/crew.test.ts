/** Casper in your door: how he is hired, when he comes along, and what he sees from there. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { daysLater, hireLookout, nextUp, storySoFar } from '#app/debug/story.ts';
import { hoursAt } from '#features/clock/api.ts';
import { carry, hurt, playerCraft } from '#features/flight/api.ts';
import { Jobs, quiet } from '#features/jobs/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { Ground } from '#features/ground/api.ts';
import { engage, findPerson, letGo, type PersonData } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { aimOf, overhead, PLACES, type Place } from '#features/places/api.ts';
import { burning, STREET } from '#features/lamps/api.ts';
import { DRUM, LIGHT, OIL } from '#features/oil/api.ts';
import { Radio } from '#features/radio/api.ts';
import { TABLE } from '#features/table/api.ts';
import { putBy } from '#features/stock/api.ts';
import { said } from '#features/talk/api.ts';
import { mayRest } from '#features/rest/api.ts';
import { fromSite } from '#world/site.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { Crew, HE, newEyes, WAGE, type Call, type CrewData } from './api.ts';

const TOWN = 'sorrel';
const DONE = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats', 'wire-gap', 'casper.home'],
  ...['bicycle', 'table'],
];
let features: SimFeature[];
const saved = new Map<string, SaveData>();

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
const park = (sim: Simulation, place: string): void => {
  const { x, z, heading } = sim.world.define(PLACES, place);
  parkAt(sim, x, z, heading);
};
const engine = (sim: Simulation, on: boolean): void => {
  sim.send('flight:engine', { on });
};
const he = ({ world }: Simulation): PersonData => findPerson(world, HE)!;
const you = ({ world }: Simulation): NonNullable<ReturnType<typeof playerCraft>> => playerCraft(world)!;
const crew = ({ world }: Simulation): CrewData => world.state(Crew);
const aboard = (sim: Simulation): boolean =>
  he(sim).aboard?.watch !== undefined && he(sim).aboard!.inside >= 1;
const asked = ({ world }: Simulation): string | undefined => world.state(Radio).question?.id;
const answer = (sim: Simulation, id: string): void => {
  sim.send('radio:answer', { answer: id });
  sim.advance(0.25);
};
const calls = (log: readonly Happened[]): (Call & { readonly time: number })[] =>
  log.flatMap((e) => (e.type === 'crew:call' ? [{ ...(e.data as unknown as Call), time: e.time }] : []));
/** What he says in the next seconds if you hang there, so many metres from somewhere, looking this way. */
const sees = (
  sim: Simulation,
  at: { readonly x: number; readonly z: number },
  height: number,
  heading = 0,
  seconds = 0.5,
): Call[] => {
  hoverAt(sim, at.x, at.z, height, heading);
  Object.assign(crew(sim), { eyes: { ...newEyes(), comes: true } });
  he(sim).aboard!.watch!.at = 1;
  const log = follow(sim);
  for (let i = 0; i < seconds * 10; i++) sim.advance(0.1);
  return calls(log);
};
const lines = (log: readonly Happened[]): string[] =>
  log.flatMap((e) => (e.type === 'radio:say' ? [(e.data as { line: string }).line] : []));
const says = (list: readonly Call[]): string[] =>
  list.map(({ say, way, n }) =>
    [say.replace('crew.call.', ''), way, n].filter((x) => x !== undefined).join(' '),
  );

/** In Sorrel, and the bicycle stands where it belongs. */
const start = async (hour = 10): Promise<Simulation> => {
  const sim = await startSim(features);
  sim.advance(1);
  storySoFar(sim, hour, DONE);
  quiet(sim.world, 1e6);
  park(sim, TOWN);
  return sim;
};

beforeAll(async () => {
  features = await allFeatures();
}, 60_000);

describe('the lookout', () => {
  it('asks for the job himself, once he has nothing else to do, and gets in', async () => {
    const sim = await start();
    until(sim, 20, () => asked(sim) === 'crew.offer');
    expect(aboard(sim)).toBe(false);
    answer(sim, 'yes');
    until(sim, 30, () => aboard(sim));
    // He sits in the door, and the door stays open.
    wait(sim, 2);
    expect(he(sim).aboard!.watch).toEqual({ out: true, at: 1 });
    expect(you(sim).craft.doors.lookout).toBe(-1);
    expect(said('crew.taken')(sim.world) && said('crew.boards')(sim.world)).toBe(true);
    keep(sim, 'in');
  }, 60_000);

  it('takes no for an answer, and asks again two days later', async () => {
    const sim = await start();
    until(sim, 20, () => asked(sim) === 'crew.offer');
    answer(sim, 'no');
    wait(sim, 30);
    engine(sim, true);
    wait(sim, 15);
    expect(crew(sim).hired).toBe(false);
    expect(he(sim).aboard).toBe(null);
    engine(sim, false);
    daysLater(sim, 1, 10);
    wait(sim, 20);
    expect(asked(sim)).toBe(undefined);
    daysLater(sim, 1, 10);
    until(sim, 30, () => asked(sim) === 'crew.offer.again');
  }, 90_000);

  it('does not ask before the bicycle is where it belongs', async () => {
    const sim = await startSim(features);
    sim.advance(1);
    storySoFar(sim, 10, DONE.slice(0, 6));
    quiet(sim.world, 1e6);
    park(sim, TOWN);
    wait(sim, 30);
    expect(asked(sim)).not.toBe('crew.offer');
  }, 60_000);
});

describe('what he sees from the door', () => {
  it('counts the metres on the way down, each of them once, and is quiet on the ground', async () => {
    const sim = await from('in');
    engine(sim, true);
    until(sim, 40, () => you(sim).craft.engine === 'running');
    wait(sim, 3);
    const log = follow(sim);
    const { x, z } = sim.world.define(PLACES, HOME);
    const pilot = new Autopilot(byCommand(sim));
    Object.assign(pilot, { cruise: 28, goal: { x, z, land: true } });
    const home = (): boolean => {
      const { p } = sim.world.need(you(sim).entity, Body);
      return you(sim).craft.read.landed && Math.hypot(p.x - x, p.z - z) < 9;
    };
    for (let i = 0; i < 260 * 20 && !home(); i++) {
      pilot.fly();
      sim.advance(0.05);
    }
    expect(home()).toBe(true);
    const all = calls(log);
    const down = all.slice(all.findIndex((c) => c.n === 20));
    const heights = down.flatMap((c) => (c.say === 'crew.call.height' ? [c.n!] : []));
    expect(heights).toEqual(heights.toSorted((a, b) => b - a));
    expect(new Set(heights).size).toBe(heights.length);
    expect(heights.length).toBeGreaterThan(6);
    expect(heights.slice(-2)).toEqual([2, 1]);
    expect(down.at(-1)!.say).toBe('crew.call.down');
    // Somebody who lands like that hears no warning, and never two things at once.
    expect(says(all).filter((c) => /blades|tail|slower|slope|wires/.test(c))).toEqual([]);
    for (const [i, c] of all.slice(1).entries()) expect(c.time - all[i]!.time).toBeGreaterThan(0.5);
    wait(sim, 2);
    expect(calls(log).length).toBe(all.length);

    // He has his feet in on the way, and out again for the landing.
    engine(sim, false);
    until(sim, 30, () => he(sim).aboard === null);
    wait(sim, 20);
    // Here he sits by the fire, and sleeps in the tent.
    const fire = fromSite(sim.world.define(PLACES, HOME), -12.4, 14.1);
    expect(Math.hypot(he(sim).x - fire.x, he(sim).z - fire.z)).toBeLessThan(0.5);
    expect(mayRest(sim.world)).toBe(true);
    keep(sim, 'home');
  }, 120_000);

  it('says which way it is to the middle, as you see it, and when you are there', async () => {
    const sim = await from('in');
    const pad = sim.world.define(PLACES, HOME);
    const off = (x: number, z: number): { x: number; z: number } => ({ x: pad.x + x, z: pad.z + z });
    // Looking north, the pad lies five metres to the west.
    expect(says(sees(sim, off(5, 0), 14, 0))).toEqual(['drift left 5']);
    expect(says(sees(sim, off(-5, 0), 14, 0))).toEqual(['drift right 5']);
    expect(says(sees(sim, off(0, 4), 14, 0))).toEqual(['drift front 4']);
    expect(says(sees(sim, off(0, -4), 14, 0))).toEqual(['drift behind 4']);
    // Looking east, what was on the left is behind you.
    expect(says(sees(sim, off(5, 0), 14, Math.PI / 2))).toEqual(['drift behind 5']);
    expect(says(sees(sim, off(0, 5), 14, Math.PI / 2))).toEqual(['drift left 5']);
    // And right above it he has nothing to say.
    expect(says(sees(sim, pad, 14, 0))).toEqual([]);
    // Unless he had to bring you there. Then he says so once.
    expect(says(sees(sim, off(5, 0), 14, 0))).toEqual(['drift left 5']);
    const log = follow(sim);
    for (let i = 0; i < 40; i++) {
      hoverAt(sim, pad.x, pad.z, 14, 0);
      sim.advance(0.1);
    }
    expect(says(calls(log))).toEqual(['hold']);
  }, 60_000);

  it('warns you of what the blades are about to touch, and never at a place where you may land', async () => {
    const sim = await from('in');
    const warned = /blades|tail|slope|wires/;
    const wrong: string[] = [];
    for (const [id, p] of sim.world.content(PLACES))
      for (const height of [2, 6, 12])
        for (const turn of [0, 1.6, 3.1]) {
          const list = says(sees(sim, p, height, p.heading + turn, 0.6)).filter((c) => warned.test(c));
          expect(you(sim).craft.wrecked).toBe(false);
          if (list.length > 0)
            wrong.push(`${id} at ${String(height)} m, turned ${String(turn)}: ${list.join(', ')}`);
        }
    expect(wrong).toEqual([]);
  }, 90_000);

  it('sees walls, trees and wires before you touch them, and which way they are', async () => {
    let sim = await from('in');
    const { world } = sim;
    const ground = world.use(Ground);
    const town = world.define(PLACES, TOWN);
    /** Comes nearer from the right, half a metre at a time, until he says something. Undefined where there is no room. */
    const comes = async (
      at: (d: number) => { readonly x: number; readonly z: number; readonly height: number },
      far = 12,
    ): Promise<string | undefined> => {
      for (let d = far; d > 4; d -= 0.5) {
        const a = at(d);
        const said = says(sees(sim, a, a.height, 0, 0.3)).find((c) => /blades|tail|wires/.test(c));
        const { wrecked } = you(sim).craft;
        if (wrecked) sim = await from('in');
        if (wrecked || said !== undefined)
          return d === far ? undefined : (said ?? 'nothing, and then it broke');
      }
      return 'nothing';
    };
    const walls: string[] = [];
    for (const { size, x, z } of town.solids ?? []) {
      const [w, h, l] = size;
      const m = fromSite(town, x, z);
      const said =
        h > 6 ? await comes((d) => ({ x: m.x + Math.min(w, l) / 2 + d, z: m.z, height: 1 })) : undefined;
      if (said !== undefined) walls.push(said);
    }
    expect(walls.length).toBeGreaterThan(2);
    expect([...new Set(walls)]).toEqual(['blades left']);

    // Trees that stand alone.
    const trees: string[] = [];
    for (let i = 0; i < 4000 && trees.length < 4; i++) {
      const [x, z] = [-1400 + (i % 80) * 35, 900 + Math.floor(i / 80) * 35];
      const [t, ...more] = ground.trees(x, z, 26);
      if (!t || more.length > 0 || t.height < 7) continue;
      const said = await comes((d) => ({ x: t.x + d, z: t.z, height: 1.5 }));
      if (said !== undefined) trees.push(said);
    }
    expect([...new Set(trees)]).toEqual(['blades left']);

    const wires: string[] = [];
    for (const { from: a, to: b } of overhead(world, -95, 38, 300)) {
      const [x, y, z] = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
      const height = (d: number): number => Math.max(1, y - ground.top(x + d, z, Infinity) - 2);
      const said = await comes((d) => ({ x: x + d, z, height: height(d) }), 16);
      if (said !== undefined) wires.push(said);
    }
    expect([...new Set(wires)]).toEqual(['wires left']);
  }, 120_000);

  it('sees where a hillside comes up to the blades, and where the ground is not level', async () => {
    let sim = await from('in');
    const { world } = sim;
    const ground = world.use(Ground);
    const seen = { steep: 0, sloping: 0, level: 0 };
    const kindOf = (x: number, z: number): keyof typeof seen | undefined => {
      const falls = (reach: number): number =>
        (ground.top(x + reach, z, 999) - ground.top(x - reach, z, 999)) / 2 / reach;
      const up = (ground.top(x + 7, z, 999) - ground.top(x, z, 999)) / 7;
      const across = Math.abs(ground.top(x, z + 2, 999) - ground.top(x, z - 2, 999)) / 4;
      const [near, far] = [falls(1.2), falls(7)];
      if (up > 0.75 && up < 0.85 && across < 0.4) return 'steep';
      if (across > 0.1) return undefined;
      if (near > 0.22 && near < 0.3 && far < 0.3 && far > 0.1) return 'sloping';
      return Math.max(Math.abs(near), Math.abs(far)) < 0.08 ? 'level' : undefined;
    };
    for (let i = 0; i < 20_000 && Math.min(...Object.values(seen)) < 3; i++) {
      const [x, z] = [-1500 + (i % 100) * 30, -1200 + Math.floor(i / 100) * 13];
      const kind = kindOf(x, z);
      if (kind === undefined || seen[kind] >= 3 || ground.trees(x, z, 16).length > 0) continue;
      const said = says(sees(sim, { x, z }, 3, 0, 0.3));
      // There was no room for a helicopter to begin with.
      if (you(sim).craft.wrecked) sim = await from('in');
      else if (!aimOf(world, you(sim).entity).goal) {
        if (kind === 'steep') expect(said, `at ${String(x)} ${String(z)}`).toContain('blades right');
        else if (kind === 'sloping') expect(said, `at ${String(x)} ${String(z)}`).toEqual(['slope left']);
        else expect(said, `at ${String(x)} ${String(z)}`).toEqual([]);
        seen[kind]++;
      }
    }
    expect(seen).toEqual({ steep: 3, sloping: 3, level: 3 });
  }, 120_000);
});

describe('a day with a lookout', () => {
  const camp = (sim: Simulation): Place => sim.world.define(PLACES, HOME);
  const runs = (sim: Simulation): void => {
    engine(sim, true);
    until(sim, 40, () => you(sim).craft.engine === 'running');
  };
  const heard = (log: readonly Happened[], type: string): number => log.filter((e) => e.type === type).length;

  it('comes back in when he hears the engine, and is no faster than he can run', async () => {
    const sim = await from('home');
    wait(sim, 40);
    expect(he(sim).aboard).toBe(null);
    const log = follow(sim);
    engine(sim, true);
    until(sim, 45, () => aboard(sim));
    expect(heard(log, 'people:boarded')).toBe(1);

    // And if you go without him, he walks back to where he was.
    const late = await from('home');
    engine(late, true);
    until(late, 20, () => he(late).busy !== null);
    wait(late, 1);
    expect(he(late).aboard).toBe(null);
    hoverAt(late, camp(late).x, camp(late).z, 20);
    const then = follow(late);
    wait(late, 1);
    expect(heard(then, 'crew:left')).toBe(1);
    expect(he(late).busy).toBe(null);
    park(late, TOWN);
    wait(late, 60);
    expect(he(late).aboard).toBe(null);
    // There, or in the tent when it rains.
    expect(he(late).lives).toMatchObject({ place: HOME });
    expect(Math.hypot(he(late).x - camp(late).x, he(late).z - camp(late).z)).toBeLessThan(30);
  }, 90_000);

  it('stays on the ground if you tell him to, until you say otherwise', async () => {
    const sim = await from('in');
    sim.send('crew:along', { along: false });
    until(sim, 15, () => he(sim).aboard === null);
    runs(sim);
    wait(sim, 30);
    expect(he(sim).aboard).toBe(null);
    engine(sim, false);
    wait(sim, 20);
    // Also with the engine off he comes at once when you ask him.
    sim.send('crew:along', { along: true });
    until(sim, 30, () => aboard(sim));
    wait(sim, 20);
    expect(aboard(sim)).toBe(true);
  }, 90_000);

  it('gets out for whoever else needs him, and comes back', async () => {
    const sim = await from('in');
    const { world } = sim;
    expect(engage(world, HE, 'cook')).toBe(undefined);
    until(sim, 10, () => he(sim).aboard === null);
    until(sim, 2, () => engage(world, HE, 'cook') !== undefined);
    runs(sim);
    wait(sim, 20);
    expect(he(sim).aboard).toBe(null);
    letGo(world, HE, 'cook');
    until(sim, 60, () => aboard(sim));
  }, 90_000);

  it('does not get in where there is no weight left for him', async () => {
    const sim = await from('home');
    carry(you(sim).craft, 'stones', 1900);
    const log = follow(sim);
    runs(sim);
    wait(sim, 20);
    expect(heard(log, 'crew:heavy')).toBe(1);
    expect(he(sim).aboard).toBe(null);
  }, 60_000);

  it('has his boots out when you are low and slow, and in when you are not', async () => {
    const sim = await start();
    hireLookout(sim);
    wait(sim, 2);
    const { x, z } = camp(sim);
    const watch = (): { out: boolean; at: number } => he(sim).aboard!.watch!;
    hoverAt(sim, x, z, 120);
    wait(sim, 3);
    expect(watch()).toEqual({ out: false, at: 0 });
    hoverAt(sim, x, z, 30, 0, 32);
    sim.advance(0.5);
    expect(watch().out).toBe(false);
    hoverAt(sim, x, z, 20);
    wait(sim, 3);
    expect(watch()).toEqual({ out: true, at: 1 });
  }, 60_000);

  it('is paid for the jobs he was along for, and for no others', async () => {
    const sim = await from('in');
    const { world } = sim;
    world.state(Jobs).quietUntil = 0;
    nextUp(sim, 'lineside.supper');
    park(sim, HOME);
    until(sim, 120, () => world.state(Jobs).offer !== null);
    sim.send('jobs:accept', {});
    sim.advance(0.5);
    const job = world.state(Jobs).active!;
    expect(crew(sim).job).toBe(null);
    hoverAt(sim, camp(sim).x, camp(sim).z, 20);
    sim.advance(0.5);
    expect(crew(sim).job).toBe(job.id);

    const log = follow(sim);
    const pays = (total: number): number => {
      const before = world.state(Outfit).money;
      world.emit('jobs:paid', { slip: { job, lines: [], total, standing: 0 } });
      sim.advance(1 / 120);
      return world.state(Outfit).money - before;
    };
    expect(pays(300)).toBe(-WAGE);
    expect(heard(log, 'crew:paid')).toBe(1);
    // Nobody takes half of next to nothing.
    crew(sim).job = job.id;
    expect(pays(40)).toBe(0);
    // And nothing at all for what others have done without him.
    crew(sim).job = null;
    expect(pays(300)).toBe(0);
    expect(heard(log, 'crew:paid')).toBe(1);
  }, 60_000);

  it('gets out to fetch a table, and counts for what hangs there on the way home', async () => {
    const sim = await from('in');
    const { world } = sim;
    const jobs = world.state(Jobs);
    jobs.done.splice(
      jobs.done.findIndex((d) => d.about === TABLE),
      1,
    );
    nextUp(sim, TABLE);
    // Nobody puts it there while you look.
    park(sim, HOME);
    wait(sim, 4);
    park(sim, TOWN);
    until(sim, 60, () => asked(sim) === 'table.offer');
    expect(aboard(sim)).toBe(true);
    const log = follow(sim);
    answer(sim, 'take');
    until(sim, 120, () => jobs.active?.stage === 'fly');
    expect(he(sim).busy).toBe(TABLE);
    const pilot = new Autopilot(byCommand(sim));
    pilot.cruise = 20;
    const flies = (done: () => boolean, most: number): void => {
      for (let i = 0; i < most * 20 && !done(); i++) {
        pilot.work();
        sim.advance(0.05);
      }
      expect(done()).toBe(true);
    };
    // He hangs it in, and has time to get in himself while the engine warms up.
    until(sim, 60, () => heard(log, 'hook:hooked') === 1);
    engine(sim, true);
    until(sim, 40, () => aboard(sim));
    expect(heard(log, 'hook:lifted')).toBe(0);
    log.length = 0;
    flies(() => you(sim).craft.read.height > 20, 60);
    flies(() => aimOf(world, you(sim).entity).height < 0.05, 320);
    // You keep it there, and leave the line on until he says that it stands.
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
    until(sim, 6, () => heard(log, 'hook:set') > 0);
    const all = says(calls(log));
    expect(all[0]).toBe('up');
    // Whoever needs no steering hears nothing of it.
    const holds = all.indexOf('hold');
    if (holds >= 0) expect(all.slice(0, holds).some((c) => /^(drift|bit)/.test(c))).toBe(true);
    // The table is down to the last metre, and the helicopter is not.
    expect(all.filter((c) => c.startsWith('height')).at(-1)).toBe('height 1');
    expect(you(sim).craft.read.height).toBeGreaterThan(4);
    expect(all.at(-1)).toBe('stands');
    expect(all.filter((c) => /blades|tail|slope|wires|swings/.test(c))).toEqual([]);
  }, 120_000);

  it('does not call from Sorrel for lamp oil when he is not in Sorrel', async () => {
    const sim = await start(15.9);
    park(sim, HOME);
    hireLookout(sim);
    const { world } = sim;
    // The flour is older than that.
    world.state(Jobs).quietUntil = 0;
    const log = follow(sim);
    until(sim, 240, () => lines(log).includes('crew.oil.4'));
    expect(world.state(Jobs).offer?.about).toBe(LIGHT);
    expect(lines(log).filter((id) => id.startsWith('crew.oil') || id.startsWith('oil.'))).toEqual(
      [1, 2, 3, 4].map((n) => `crew.oil.${n}`),
    );
  });

  it('has his mother light the street while he sits by your fire, and sees it from the air', async () => {
    const sim = await from('home');
    const { world } = sim;
    engine(sim, false);
    wait(sim, 20);
    daysLater(sim, 1, 17.2);
    putBy(world, TOWN, OIL, 2 * DRUM);
    quiet(world, 1e6);
    const log = follow(sim);
    until(sim, 240, () => log.some((e) => e.type === 'lamps:home' && e.data.who === 'hedda'));
    expect(log.flatMap((e) => (e.type === 'lamps:lit' ? [e.data.who] : []))).not.toContain(HE);
    expect(burning(world)).toBe(STREET);
    expect(lines(log)).toContain('lamps.hers.1');
    expect(findPerson(world, 'hedda')).toMatchObject({ tool: null, works: null, busy: null });
    // He does not walk over four hills to talk with them by the well.
    expect(Math.hypot(he(sim).x - camp(sim).x, he(sim).z - camp(sim).z)).toBeLessThan(40);

    engine(sim, true);
    until(sim, 60, () => aboard(sim));
    until(sim, 400, () => hoursAt(world) % 24 > 19.2);
    const { x, z } = world.define(PLACES, TOWN);
    for (const off of [900, 600, 300, 150]) {
      hoverAt(sim, x + off, z + off / 2, 70);
      wait(sim, 3);
    }
    until(sim, 20, () => said('crew.lamps')(world));
  }, 120_000);

  it('lights his street before he gets in', async () => {
    const sim = await from('in');
    const { world } = sim;
    engine(sim, true);
    until(sim, 40, () => you(sim).craft.engine === 'running');
    engine(sim, false);
    until(sim, 30, () => he(sim).aboard === null);
    daysLater(sim, 1, 17.35);
    putBy(world, TOWN, OIL, DRUM);
    quiet(world, 1e6);
    until(sim, 120, () => burning(world) === 2);
    engine(sim, true);
    wait(sim, 5);
    expect(said('crew.round')(world)).toBe(true);
    until(sim, 120, () => aboard(sim));
    expect(burning(world)).toBe(STREET);
    expect(he(sim).tool).toBe(null);
  }, 120_000);

  it('comes out of a crash in one piece, and goes on living at the camp', async () => {
    const sim = await from('in');
    hoverAt(sim, camp(sim).x + 300, camp(sim).z, 30);
    hurt(sim.world, you(sim).entity, 1, 'ground');
    sim.advance(0.2);
    expect(he(sim).lives).toMatchObject({ place: HOME });
  }, 60_000);

  it('sits where he sat when you load the game', async () => {
    const sim = await from('in');
    hoverAt(sim, camp(sim).x, camp(sim).z, 30);
    wait(sim, 2);
    keep(sim, 'air');
    const again = await from('air');
    sim.advance(1);
    again.advance(1);
    expect(aboard(again)).toBe(true);
    expect(he(again).aboard!.watch).toEqual(he(sim).aboard!.watch);
    expect(crew(again)).toEqual(crew(sim));
  }, 60_000);
});
