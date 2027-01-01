/** Supper for Emil: a pot with a lid that does not fit, a wire, a lantern before it, and a man who counts spoons. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  wrapAngle,
  type GameEvents,
  type SaveData,
  type SimFeature,
  type Simulation,
} from '#kernel/index.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
import { Hold } from '#features/cargo/api.ts';
import { hourOf } from '#features/clock/api.ts';
import { crash, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs, type SlipLine } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { closest, goalOf, LANDINGS, overhead } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { play } from '../../../tests/support/journey.ts';
import { Lineside, type LinesideData } from './api.ts';
import { cartAt } from './cart.ts';
import { vigour } from './steps.ts';
import { CAMP, marshal, SUPPER } from './supper.ts';
import { HE } from './work.ts';

interface Game {
  readonly sim: Simulation;
  readonly s: LinesideData;
  readonly jobs: ReturnType<typeof jobsOf>;
  readonly he: PersonData;
  readonly said: string[];
  readonly suppers: GameEvents['lineside:supper'][];
}
const jobsOf = ({ world }: Simulation) => world.state(Jobs);

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const watch = (sim: Simulation): Game => {
  const said: string[] = [];
  const suppers: GameEvents['lineside:supper'][] = [];
  sim.listen((e) => {
    if (e.type === 'radio:say') said.push(e.data.line);
    if (e.type === 'lineside:supper') suppers.push(e.data);
  });
  const { world } = sim;
  return { sim, s: world.state(Lineside), jobs: jobsOf(sim), he: findPerson(world, HE)!, said, suppers };
};
/** What has been done by then. Oil is there too, or Casper would ask for it first. */
const STORY = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', 'casper.home', 'oil-sorrel'];
/** Emil has mended the telegraph for so many days, and you stand on your pad at this hour. */
const after = async (days: number, hour: number): Promise<Game> => {
  const sim = await startSim(features);
  sim.advance(1);
  storySoFar(sim, 8.8, STORY);
  sim.advance(0.1);
  daysLater(sim, days, hour);
  return watch(sim);
};
const load = async (save: SaveData): Promise<Game> =>
  watch(await startSim(features, { save: structuredClone(save) }));
const save = ({ sim }: Game): SaveData => JSON.parse(JSON.stringify(sim.save())) as SaveData;
const until = ({ sim }: Game, done: () => boolean, most: number): void => {
  for (let i = 0; i < most * 10 && !done(); i++) sim.advance(0.1);
  expect(done()).toBe(true);
};
const pot = ({ sim: { world } }: Game) => world.need(playerCraft(world)!.entity, Hold).crates[0];
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
const landing = ({ sim: { world } }: Game) => {
  const l = world.define(LANDINGS, CAMP);
  if (!('where' in l)) throw new Error('It is where he camps');
  return { ...l.where(world), light: l.light?.(world) };
};
/** You are back on your pad with the engine off. */
const home = ({ sim }: Game): void => {
  const { x, z, heading } = goalOf(sim.world, HOME);
  parkAt(sim, x, z, heading);
};
const amounts = (lines: readonly SlipLine[] = []): Record<string, number> =>
  Object.fromEntries(lines.map((l) => [l.text, l.amount]));

describe('Supper for Emil', () => {
  it('gets there by the light of his lantern, is counted, paid by the spoon, and eaten', async () => {
    const g = await after(1, 17.3);
    const { s, he, jobs, sim } = g;
    const { world } = sim;
    play(sim, () => s.does === 'signals' && far(he, marshal(world, s)) < 0.2);
    expect(jobs.active).toMatchObject({ about: SUPPER, stage: 'fly' });
    // There is room for the blades. He stands before the wire with his lantern and looks at whoever comes. Somebody who
    // looks at the wire as well sees him past their own nose.
    const at = landing(g);
    until(g, () => he.way.length === 0 && Math.cos(he.heading - he.face!) > 0.99, 5);
    const [wire] = overhead(world, at.x, at.z, 60).map((w) => closest(w, at.x, at.z));
    expect(wire!.away).toBeGreaterThan(12);
    expect(world.use(Ground).trees(at.x, at.z, 14)).toHaveLength(0);
    expect(at.light).toBe(he);
    expect(far(he, at)).toBeGreaterThan(8);
    const [behind] = overhead(world, he.x, he.z, 60).map((w) => closest(w, he.x, he.z));
    expect(behind!.away).toBeGreaterThan(2);
    expect(behind!.away).toBeLessThan(wire!.away - 7);
    const way = (p: { x: number; z: number }): number => Math.atan2(p.x - at.x, at.z - p.z);
    const aside = Math.abs(wrapAngle(way(he) - way(wire!)));
    expect(aside).toBeGreaterThan(0.35);
    expect(aside).toBeLessThan(0.7);
    expect(Math.cos(he.heading - Math.atan2(at.x - he.x, he.z - at.z))).toBeGreaterThan(0.98);
    play(sim, () => jobs.slip !== null);
    const [{ spoons }] = g.suppers as [GameEvents['lineside:supper']];
    expect(spoons).toBeGreaterThan(30);
    expect(amounts(jobs.slip!.lines)).toEqual({
      'lineside.supper.fee': 60,
      'lineside.supper.spoons': 4 * spoons,
    });
    expect(world.need(playerCraft(world)!.entity, Hold).crates).toHaveLength(0);
    // He puts it down beside his stool and eats. The lantern stays before the wire for as long as you do.
    const lamp = { ...he.lamp! };
    until(g, () => he.works?.does === 'sup', 60);
    expect(he.rests).toBe('sits');
    expect(far(s.box!, he)).toBeLessThan(1.4);
    expect(s.box!.left).toBeGreaterThan(0.75);
    until(g, () => s.eats === null, 200);
    expect([s.box!.left, s.box!.open, he.works]).toEqual([0, false, null]);
    sim.advance(5);
    expect([s.does, he.lamp]).toEqual(['rests', lamp]);
    home(g);
    until(g, () => !he.beacon, 60);
    expect(he.lamp).toBe(null);
    expect(far(he, cartAt(s.cart!))).toBeLessThan(2);
    for (const line of ['offer.1', 'stands', 'lantern', 'leaves', 'eats.1'])
      expect(g.said).toContain(`lineside.supper.${line}`);
    expect(g.said.some((l) => l.startsWith('lineside.supper.counted.'))).toBe(true);
    // It comes once an evening.
    expect(hourOf(world)).toBeLessThan(20);
    sim.send('jobs:read', {});
    sim.advance(30);
    expect(jobs.offer).toBe(null);

    // The day after he works faster, and takes the pot along.
    daysLater(sim, 0, 7.2);
    expect(vigour(world, s)).toBeGreaterThan(1.22);
    daysLater(sim, 0, 12);
    expect([s.box, s.pots]).toEqual([null, 1]);
    daysLater(sim, 0, 8);
    expect(vigour(world, s)).toBe(1);
  });

  it('is worth what is left in the pot, and nothing is left if you fly like that', async () => {
    const g = await after(1, 18.4);
    const { s, jobs, sim } = g;
    play(sim, () => jobs.active?.stage === 'fly');
    const early = save(g);
    pot(g)!.condition = 0.51;
    play(sim, () => jobs.slip !== null);
    const [{ spoons }] = g.suppers as [GameEvents['lineside:supper']];
    expect(spoons).toBeGreaterThan(15);
    expect(spoons).toBeLessThan(21);
    expect(amounts(jobs.slip!.lines)).toEqual({
      'lineside.supper.fee': 60,
      'haul.slip.night': 10,
      'lineside.supper.spoons': 4 * spoons,
    });
    expect(g.said).toContain('lineside.supper.half');

    const none = await load(early);
    pot(none)!.condition = 0;
    play(none.sim, () => none.jobs.slip !== null);
    expect(none.suppers).toEqual([{ spoons: 0 }]);
    expect(amounts(none.jobs.slip!.lines)).toEqual({ 'lineside.supper.fee': 60, 'haul.slip.night': 10 });
    until(none, () => none.s.does === 'rests', 60);
    expect([none.s.eats, none.he.works]).toEqual([null, null]);
    expect(none.said).toContain('lineside.supper.none');
    expect(s.fed!.spoons).toBe(spoons);
  });

  it('is not asked for where nobody can land, nor late at night', async () => {
    const first = await after(0, 18);
    expect(first.s.camp).toMatchObject({ land: null });
    first.sim.advance(40);
    expect(first.jobs.offer?.about).not.toBe(SUPPER);
    const g = await after(1, 20);
    until(g, () => g.jobs.offer?.about === SUPPER, 20);
    until(g, () => g.jobs.offer?.about !== SUPPER, 90);
    expect(hourOf(g.sim.world)).toBeGreaterThan(20.3);
  });

  it('minds a tail, and when you give up he hangs his lantern back on the cart and has biscuits', async () => {
    const g = await after(1, 17.6);
    const { s, he, jobs, sim } = g;
    play(sim, () => s.does === 'signals' && far(he, marshal(sim.world, s)) < 0.2);
    // He would like to be seen, and says so when he only sees your tail.
    const at = landing(g);
    const toHim = Math.atan2(he.x - at.x, at.z - he.z);
    const minds = (): boolean => g.said.some((l) => l.startsWith('lineside.supper.tail.'));
    hoverAt(sim, at.x, at.z, 14, toHim, 0);
    sim.advance(8);
    expect(minds()).toBe(false);
    hoverAt(sim, at.x, at.z, 14, toHim + Math.PI, 0);
    sim.advance(1);
    expect(minds()).toBe(true);

    sim.send('jobs:drop', {});
    sim.advance(0.1);
    home(g);
    until(g, () => !he.beacon, 40);
    until(g, () => s.does === 'rests', 30);
    expect(g.said).toContain('lineside.supper.dropped.2');
    expect(s.fed).toMatchObject({ spoons: 0 });
    sim.advance(20);
    expect(jobs.offer?.about).not.toBe(SUPPER);
    // Dagny has made too much again the next day.
    daysLater(sim, 1, 17.6);
    until(g, () => jobs.offer?.about === SUPPER, 40);
  });

  it('comes from a second pot if you crash with the first', async () => {
    const g = await after(1, 17.3);
    const { jobs, sim } = g;
    const { world } = sim;
    play(sim, () => jobs.active?.stage === 'fly' && g.s.does === 'signals');
    const { entity, craft } = playerCraft(world)!;
    crash(world, entity, craft, 'ground');
    sim.advance(1);
    sim.send('player:recover', {});
    until(g, () => jobs.offer?.about === SUPPER, 60);
    sim.advance(1);
    expect(g.said).toContain('lineside.supper.offer.second');
  });

  it('goes on after a saved game is loaded, whatever he is at', async () => {
    const g = await after(1, 17.3);
    const { s, sim } = g;
    const saves = new Map<string, SaveData>();
    play(sim, () => {
      if (['signals', 'collects', 'counts', 'carries'].includes(s.does) && !saves.has(s.does)) {
        sim.advance(0.7);
        saves.set(s.does, save(g));
      }
      return s.does === 'serves';
    });
    expect(saves.size).toBe(4);
    for (const [does, data] of saves) {
      const again = await load(data);
      if (again.s.fed === null) play(again.sim, () => again.s.fed !== null);
      expect(again.s.fed!.spoons, does).toBeGreaterThan(30);
      // He does not stand on his own fire, nor leave the pot behind.
      until(again, () => again.he.works?.does === 'sup', 90);
      expect(far(again.s.box!, again.he), does).toBeLessThan(1.4);
      expect(again.sim.world.need(playerCraft(again.sim.world)!.entity, Body).p.y, does).toBeGreaterThan(0);
    }
  });
});
