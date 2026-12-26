/** Emil mends the telegraph on the far bank: pole by pole, by daylight, whatever the weather and the player do. */
import { beforeAll, describe, expect, it } from 'vitest';
import { lerp, type GameEvents, type SaveData, type SimFeature, type Simulation } from '#kernel/index.ts';
import { endsOf, sagOf } from '#world/line.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { hourOf, hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { letRain } from '#features/showers/api.ts';
import { join, raise, seeTo, Telegraph } from '#features/telegraph/api.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { camped, Lineside, type LinesideData } from './api.ts';
import { cartAt } from './cart.ts';
import { begins } from './hours.ts';
import { alongRoad, roadAt } from './road.ts';
import { FIRST, stopAt, wayOut } from './stops.ts';
import { besidePole } from './watch.ts';
import { barOf, HE, WORKS } from './work.ts';

type Did = { [K in keyof GameEvents]: { readonly type: K; readonly data: GameEvents[K] } }[keyof GameEvents];
interface Game {
  readonly sim: Simulation;
  readonly s: LinesideData;
  readonly he: PersonData;
  readonly events: Did[];
  readonly said: string[];
}

let features: SimFeature[];
beforeAll(async () => {
  // He needs nobody but these, and a day of his is over sooner without the rest of the valley.
  features = only(await allFeatures(), 'lineside');
});

const watch = (sim: Simulation): Game => {
  const events: Did[] = [];
  const said: string[] = [];
  sim.listen((e) => {
    if (e.type.startsWith('lineside:')) events.push(e);
    if (e.type === 'radio:say') said.push(e.data.line);
  });
  const { world } = sim;
  return { sim, s: world.state(Lineside), he: findPerson(world, HE)!, events, said };
};
/** The wire hangs over the gap, and it is this late. */
const begin = async (hour: number): Promise<Game> => {
  const sim = await startSim(features);
  sim.advance(1);
  storySoFar(sim, hour, ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap']);
  sim.advance(0.1);
  return watch(sim);
};
const load = async (save: SaveData): Promise<Game> =>
  watch(await startSim(features, { save: structuredClone(save) }));
const until = (g: Game, done: () => boolean, most: number, each?: () => void): void => {
  for (let i = 0; i < most * 10 && !done(); i++) {
    g.sim.advance(0.1);
    each?.();
  }
  expect(done(), `at last he ${g.s.does}`).toBe(true);
};
const happened = <K extends Did['type']>({ events }: Game, type: K): GameEvents[K][] =>
  events.filter((e) => e.type === type).map((e) => e.data as GameEvents[K]);
/** He has done all the poles up to this one, and stands behind his cart a few metres before it. */
const before = (g: Game, pole: number): void => {
  const { world } = g.sim;
  const { line } = world.use(Telegraph);
  g.s.strung = g.s.strung.map(() => true);
  for (const i of [FIRST, ...wayOut(world).map((l) => l.pole)]) {
    if (i <= pole) break;
    const leg = wayOut(world).find((l) => l.pole === i);
    if (line.poles[i]!.broken) raise(world, i, 1);
    if (leg) join(world, leg.span, leg.wire, leg.pole);
    seeTo(world, i);
  }
  const { s, off } = stopAt(world, pole);
  Object.assign(g.s, { does: 'thinks', since: world.time, arm: null, pole: null });
  Object.assign(g.s.cart!, { s: s - 5, off, heading: roadAt(s - 5).heading });
  const { x, z, heading } = barOf(g.s);
  Object.assign(g.he, { x, z, x0: x, z0: z, heading, face: heading, way: [], y: null, works: null });
};

describe('Emil on the far bank', () => {
  it('ties the wire on along the bridge and sees to the first poles', async () => {
    const g = await begin(8.8);
    const { world } = g.sim;
    const t = world.use(Telegraph);
    const was = { x: g.he.x, z: g.he.z, y: g.he.y, cart: cartAt(g.s.cart!) };
    let jump = 0;
    until(
      g,
      () => happened(g, 'lineside:pole').length === 2,
      340,
      () => {
        const cart = cartAt(g.s.cart!);
        const steps = [
          Math.hypot(g.he.x - was.x, g.he.z - was.z),
          Math.hypot(cart.x - was.cart.x, cart.z - was.cart.z),
          g.he.y === null || was.y === null ? 0 : Math.abs(g.he.y - was.y),
        ];
        jump = Math.max(jump, ...steps);
        Object.assign(was, { x: g.he.x, z: g.he.z, y: g.he.y, cart });
      },
    );
    // Nobody and nothing is ever suddenly somewhere else. He walks 1.4 m/s.
    expect(jump).toBeLessThan(0.22);
    expect(happened(g, 'lineside:begun')).toHaveLength(1);
    expect(happened(g, 'lineside:pole').map((e) => [e.pole, e.count, e.new])).toEqual([
      [112, 1, true],
      [111, 2, true],
    ]);
    for (const i of [112, 111]) {
      expect(t.raised[i]).toBe(1);
      expect(t.seen[i]).toBe(1);
    }
    const leg = wayOut(world).find((l) => l.pole === 111)!;
    expect(t.up[leg.span]! & (1 << leg.wire)).not.toBe(0);
    expect(t.live[leg.span]).toBe(1 << leg.wire);
    // And he has said what there is to say about it, each thing once.
    const about = g.said.filter((l) => l.startsWith('lineside.'));
    expect(about).toEqual([
      ...['begun.1', 'begun.2', 'begun.3', 'cart', 'first', 'spruce'].map((l) => `lineside.${l}`),
    ]);
  });

  it('goes on where he was after a saved game is loaded, whatever he was at', async () => {
    const g = await begin(8.8);
    before(g, 106);
    const at: { does: string; save: SaveData }[] = [];
    let does = '';
    const path: { x: number; z: number; climbs: number; does: string }[] = [];
    const note = ({ he, s }: Game): (typeof path)[number] => ({
      ...{ x: he.x, z: he.z, climbs: he.climbs ?? 0, does: s.does },
    });
    until(
      g,
      () => happened(g, 'lineside:pole').length === 1 && g.s.does === 'rolls',
      240,
      () => {
        path.push(note(g));
        if (g.s.does === does) return;
        does = g.s.does;
        at.push({ does, save: JSON.parse(JSON.stringify(g.sim.save())) as SaveData });
      },
    );
    for (let i = 0; i < 80; i++) {
      g.sim.advance(0.1);
      path.push(note(g));
    }
    expect(at.length).toBeGreaterThan(18);
    const start = at[0]!.save.time;
    for (const { does, save } of at) {
      const again = await load(save);
      expect(again.s.does).toBe(does);
      again.sim.advance(7);
      const then = path[Math.round((save.time - start) * 10) + 70]!;
      const now = note(again);
      expect(Math.hypot(now.x - then.x, now.z - then.z), does).toBeLessThan(0.35);
      expect(Math.abs(now.climbs - then.climbs), does).toBeLessThan(0.2);
    }
  });

  it('works by daylight, sits by a fire in the evening, sleeps, and packs up in the morning', async () => {
    const g = await begin(8.8);
    before(g, 104);
    g.sim.send('clock:pass', { until: 16.7 });
    g.sim.advance(0.2);
    // He stops for the day, wherever he is by now.
    expect(camped(g.sim.world)).toBe(true);
    expect(g.s.does).toBe('rests');
    expect(g.he.rests).toBe('sits');
    const { poles } = g.s;
    expect(poles).toBeGreaterThan(4);
    const [went] = happened(g, 'lineside:went');
    expect(went?.poles).toBe(poles);
    // The hours of the night bring nothing.
    g.sim.send('clock:pass', { until: 3 });
    g.sim.advance(0.2);
    expect([g.s.does, g.he.rests, g.s.poles]).toEqual(['sleeps', 'lies', poles]);
    // He gets up, folds his stool, takes down the lean-to and goes on, and nothing is left behind but the ring of stones.
    g.sim.send('clock:pass', { until: 6.5 });
    g.sim.advance(0.2);
    const seen = new Set<string>();
    until(
      g,
      () => happened(g, 'lineside:pole').length === 1,
      360,
      () => seen.add(g.s.does),
    );
    for (const does of ['sleeps', 'rests', 'folds', 'packs', 'loads', 'rolls', 'climbs'])
      expect([...seen]).toContain(does);
    expect([camped(g.sim.world), g.s.camp, g.s.stool, g.s.poles]).toEqual([false, null, false, poles + 1]);
    expect(g.s.hearth).not.toBe(null);
    expect(hourOf(g.sim.world)).toBeLessThan(8.6);
  });

  it('makes camp by himself when it gets late, while you watch', async () => {
    const g = await begin(16.45);
    before(g, 104);
    // He finishes what he has begun.
    until(g, () => happened(g, 'lineside:camp').length === 1, 420);
    expect(happened(g, 'lineside:pole').map((e) => e.pole)).toEqual([104]);
    until(g, () => g.s.does === 'rests' && g.he.rests === 'sits', 20);
    const { camp } = g.s;
    const to = (at: { x: number; z: number }): number => Math.hypot(at.x - camp!.x, at.z - camp!.z);
    expect(to(g.he)).toBeLessThan(3);
    expect(to(cartAt(g.s.cart!))).toBeLessThan(9);
    // There is room for a helicopter, but not on top of his fire.
    expect(to(camp!.land)).toBeGreaterThan(18);
    expect(to(camp!.land)).toBeLessThan(40);
    expect(g.said).toContain('lineside.camp');
  });

  it('has seen to every pole after some days, and then there is no more wire', async () => {
    const g = await begin(8.8);
    const { world } = g.sim;
    const all = wayOut(world).length + 1;
    const days: number[] = [];
    for (let i = 0; i < 12 && happened(g, 'lineside:went').at(-1)?.left !== 0; i++) {
      // In all sorts of pieces: an hour, an evening, a night and the morning after it, a whole day.
      g.sim.send('clock:pass', { until: [9.6, 17.5, 7.4, 21.5, 21.4][i % 5]! });
      g.sim.advance(0.2);
      days.push(g.s.poles);
    }
    expect(g.s.poles).toBe(all);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(happened(g, 'lineside:went').reduce((sum, e) => sum + e.poles, 0)).toBe(all);
    const { seen, line, raised, up } = world.use(Telegraph);
    for (const { pole, span, wire } of wayOut(world)) {
      expect(seen[pole]).toBe(1);
      expect(line.poles[pole]!.broken ? raised[pole] : 1).toBe(1);
      expect(up[span]! & (1 << wire)).not.toBe(0);
    }
    // He stays there, by day too, until somebody brings more.
    g.sim.send('clock:pass', { until: 11 });
    g.sim.advance(3);
    expect(g.s.does).toBe('rests');
    expect(camped(world)).toBe(true);
  });

  it('begins in the morning with what does not fit into the day', () => {
    const [from, to] = WORKS;
    expect(begins(9)).toBe(9);
    expect(begins(24 + 9)).toBe(24 + 9);
    expect(begins(3)).toBe(from);
    expect(begins(to)).toBe(24 + from);
    expect(begins(24 + 23)).toBe(48 + from);
    // However it is rounded, it never stays where it is.
    for (let day = 0; day < 400; day++) expect(begins(begins(day * 24 + to))).toBe(begins(day * 24 + to));
  });

  it('waits for heavy rain to be over, unless he is up on the ladder', async () => {
    const g = await begin(9);
    before(g, 106);
    const { world } = g.sim;
    until(g, () => g.s.does === 'fetches', 60);
    const at = { x: g.he.x, z: g.he.z };
    letRain(world, { ...at, from: hoursAt(world) - 0.2, lasts: 0.5, vx: 0, vz: 0, wide: 400, hard: 0.9 });
    g.sim.advance(20);
    expect([g.s.does, g.s.held]).toEqual(['fetches', true]);
    const { x, z } = g.he;
    g.sim.advance(10);
    expect([g.he.x, g.he.z]).toEqual([x, z]);
    until(g, () => g.s.does === 'climbs', 120);
  });

  it('holds on for as long as a rotor blows on him, and says so', async () => {
    const g = await begin(9);
    before(g, 106);
    until(g, () => g.s.does === 'hauls', 90);
    const { x, z, heading } = g.he;
    hoverAt(g.sim, x - Math.sin(heading) * 9, z + Math.cos(heading) * 9, 9, heading);
    g.sim.advance(4);
    expect(happened(g, 'lineside:blown')).toEqual([{ up: true }]);
    expect([g.s.held, g.he.works]).toEqual([true, null]);
    g.sim.advance(12);
    expect(g.s.does).toBe('hauls');
    expect(g.said).toContain('lineside.blown.up');
    // It goes away, and he goes on.
    hoverAt(g.sim, x + 300, z + 300, 60);
    until(g, () => happened(g, 'lineside:pole').length === 1, 40);
    expect(happened(g, 'lineside:blown')).toHaveLength(1);
  });

  it('waits behind his cart while you are parked in front of it', async () => {
    const g = await begin(9);
    before(g, 106);
    const { s, off } = stopAt(g.sim.world, 106);
    Object.assign(g.s.cart!, { s: s - 40, off });
    Object.assign(g.he, barOf(g.s));
    const { x, z, heading } = roadAt(s - 20, 1);
    parkAt(g.sim, x, z, heading);
    until(g, () => happened(g, 'lineside:waits').length === 1, 60);
    g.sim.advance(5);
    const stands = g.s.cart!.s;
    expect(stands).toBeGreaterThan(s - 39);
    expect(stands).toBeLessThan(s - 22);
    g.sim.advance(5);
    expect(g.s.cart!.s).toBeCloseTo(stands, 3);
    expect(g.said).toContain('lineside.waits');
    parkAt(g.sim, x + 400, z + 400, 0);
    until(g, () => g.s.does === 'goes', 60);
  });

  it('walks back to a wire that has been flown through', async () => {
    const g = await begin(9);
    before(g, 103);
    const { world } = g.sim;
    const t = world.use(Telegraph);
    // Into the middle of one that he has joined up, level with the nose, from where there are no trees.
    const leg = wayOut(world).find((l) => l.pole === 105)!;
    const span = t.line.spans[leg.span]!;
    const [a, b] = endsOf(t.line, span, leg.wire);
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const across = Math.atan2(-dz, -dx);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - sagOf(span, leg.wire), z: (a.z + b.z) / 2 };
    hoverAt(g.sim, mid.x - Math.sin(across) * 15, mid.z + Math.cos(across) * 15, 5, across, 19);
    const you = playerCraft(world)!;
    world.need(you.entity, Body).p.y = mid.y + 0.3;
    you.craft.hold.height = mid.y + 0.3;
    g.sim.send('flight:stick', { pitch: 0.5, roll: 0, yaw: 0, climb: 0 });
    g.sim.advance(2);
    g.sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
    expect(t.up[leg.span]! & (1 << leg.wire)).toBe(0);
    hoverAt(g.sim, 0, 1500, 60);
    // He goes on with the pole he is at, and then he turns round.
    until(g, () => happened(g, 'lineside:back').length === 1, 160);
    expect(happened(g, 'lineside:back')[0]!.pole).toBe(105);
    expect(happened(g, 'lineside:back')[0]!.metres).toBeGreaterThan(60);
    until(g, () => (t.up[leg.span]! & (1 << leg.wire)) !== 0, 260);
    expect(g.said).toContain('lineside.back');
    // That pole he had counted already.
    expect(happened(g, 'lineside:pole').map((e) => e.pole)).toEqual([103]);
  });

  it('can be watched at every pole, with nothing in the way', async () => {
    const { sim } = await begin(9);
    const { world } = sim;
    const ground = world.use(Ground);
    for (const { pole } of wayOut(world)) {
      const { ladder, s } = stopAt(world, pole);
      const { foot, top } = ladder;
      for (const away of [-24, 24]) {
        const you = roadAt(s + away, 0);
        const from = besidePole(world, pole, you);
        expect(from, `at pole ${pole}`).toBeDefined();
        const { x, z } = from!;
        expect(Math.hypot(x - you.x, z - you.z)).toBeGreaterThan(9.9);
        const eye = ground.height(x, z) + 1.6;
        // He has to be seen at the top of the ladder, at least, and no trunk stands before him.
        for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const [px, pz] = [lerp(x, top.x, k), lerp(z, top.z, k)];
          expect(lerp(eye, top.y, k), `at pole ${pole}`).toBeGreaterThan(ground.height(px, pz));
        }
        const near = ground.trees(x, z, 1.2);
        expect(near.filter((t) => Math.hypot(t.x - x, t.z - z) < t.trunk + 0.5)).toEqual([]);
        expect(Math.abs(alongRoad(from!).s - alongRoad(foot).s)).toBeLessThan(13);
      }
    }
  });
});
