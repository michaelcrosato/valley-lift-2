/** Somebody under a hovering helicopter, who gets a ring into its hook with a pole. */
import { describe, expect, it } from 'vitest';
import {
  defineSim,
  quatToHeading,
  type Entity,
  type SaveData,
  type Simulation,
  type World,
} from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { addLoad, loadOf, Slung } from '#features/hook/api.ts';
import { engage, findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { reel } from '#features/wire/reel.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { HOVERS, poleOf, rigging, rigOff, rigOn, setPole, type Wish } from './api.ts';

const POLE = 'test-pole';
/** Where the pole stands, ahead of the pad, and the load behind it. */
const STAND = { x: 0, z: -13 };
const camp = (world: World, x: number, z: number): { x: number; z: number; heading: number } =>
  standAt(world.define(PLACES, 'larkspur'), { x, z, turn: 0 });
const mine = (world: World): Entity => playerCraft(world)!.entity;
const dagny = (world: World) => findPerson(world, 'dagny')!;

interface Scene {
  readonly sim: Simulation;
  readonly world: World;
  readonly load: Entity;
  readonly wants: Wish[];
  /** Puts the hook so far to the right of the pole and ahead of it, with the skids that high. */
  readonly hover: (high: number, right?: number, ahead?: number) => void;
  readonly until: (done: () => boolean, most?: number) => number;
}
const scene = async (save?: SaveData): Promise<Scene> => {
  const all = await allFeatures();
  const drum = defineSim({ id: 'drum', requires: ['hook'], content: [...reel] });
  const some = [...only(all, 'rig', 'larkspur', 'dagny'), drum];
  const sim = await startSim(some, save ? { save } : {});
  const { world } = sim;
  const wants: Wish[] = [];
  sim.listen((e) => {
    if (e.type === 'rig:wants') wants.push(e.data.what);
  });
  let load: Entity;
  if (save) load = [...world.query(Slung)][0]![0];
  else {
    sim.advance(1);
    const at = camp(world, 0.3, STAND.z - 3.1);
    const { y } = world.need(mine(world), Body).p;
    load = addLoad(world, 'reel', { x: at.x, y: y - 1.7, z: at.z }, at.heading);
    const stand = camp(world, STAND.x, STAND.z);
    engage(world, 'dagny', 'test');
    setPole(world, POLE, stand);
    rigOn(world, { who: 'dagny', by: 'test', load, stand, pole: POLE });
  }
  return {
    ...{ sim, world, load, wants },
    hover(high, right = 0, ahead = 0) {
      const at = camp(world, STAND.x + right, STAND.z - ahead - 0.1);
      hoverAt(sim, at.x, at.z, high, at.heading);
    },
    until(done, most = 40) {
      const from = world.time;
      while (!done() && world.time - from < most) sim.advance(0.1);
      return world.time - from;
    },
  };
};
const [LOW, HIGH] = HOVERS;
const MIDDLE = (LOW + HIGH) / 2;

describe('somebody with a pole', () => {
  it('has the ring up before anybody comes, and out of a helicopter’s way once it is on', async () => {
    const { sim, world, load, hover, until, wants } = await scene();
    const p = dagny(world);
    // From her radio to the ring, and from there to the pole.
    expect(until(() => rigging(world, load)?.does === 'holds')).toBeLessThan(15);
    sim.advance(1);
    const slung = world.need(load, Slung);
    const { y } = world.need(load, Body).p;
    expect(slung.held).toBe(true);
    expect(slung.ring.y - y).toBeGreaterThan(1.8);
    expect(p.tool).toBe('pole');
    expect(poleOf(world, POLE)?.has).toBe('dagny');

    hover(MIDDLE);
    expect(until(() => loadOf(world, mine(world)) !== undefined)).toBeLessThan(5);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
    expect(wants).toEqual([]);
    sim.advance(3.5);
    const stand = camp(world, STAND.x, STAND.z);
    const away = Math.hypot(p.x - stand.x, p.z - stand.z);
    expect(away).toBeGreaterThan(6);
    // Nor does she stand where the load is about to go.
    const { x, z } = world.need(load, Body).p;
    expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(6);

    // Once it has flown off with it she puts the pole back where it was, and is done.
    const off = camp(world, 40, -160);
    const pilot = new Autopilot(byCommand(sim));
    pilot.goal = { x: off.x, z: off.z, land: false };
    until(() => {
      pilot.fly();
      return rigging(world, load) === undefined;
    });
    expect(rigging(world, load)).toBeUndefined();
    expect(loadOf(world, mine(world))?.entity).toBe(load);
    const pole = poleOf(world, POLE)!;
    expect(pole.has).toBeNull();
    expect(Math.hypot(pole.x - stand.x, pole.z - stand.z)).toBeLessThan(0.1);
    expect([p.tool, p.hammer, p.works, p.hand]).toEqual([null, null, null, null]);
  });

  it('cannot reach one that is too high, and says so', async () => {
    const { sim, world, load, hover, until, wants } = await scene();
    until(() => rigging(world, load)?.does === 'holds');
    hover(HIGH + 1.6);
    sim.advance(9);
    expect(loadOf(world, mine(world))).toBeUndefined();
    expect(wants.length).toBeGreaterThan(0);
    expect(wants.length).toBeLessThan(3);
    expect(new Set(wants)).toEqual(new Set(['lower']));
    hover(HIGH - 0.4);
    until(() => loadOf(world, mine(world)) !== undefined, 6);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
  });

  it('gets out from under one that comes too low, and is back when it goes up', async () => {
    const { sim, world, load, hover, until, wants } = await scene();
    until(() => rigging(world, load)?.does === 'holds');
    hover(1);
    sim.advance(2.5);
    const p = dagny(world);
    const body = world.need(mine(world), Body);
    const own = toSite({ x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) }, p.x, p.z);
    expect(Math.abs(own.x)).toBeGreaterThan(2.5);
    expect(wants[0]).toBe('higher');
    // The ring comes along.
    expect(world.need(load, Slung).held).toBe(true);
    hover(MIDDLE);
    until(() => loadOf(world, mine(world)) !== undefined, 12);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
  });

  it('takes a step or two after the hook, but does not run after it', async () => {
    const near = await scene();
    near.until(() => rigging(near.world, near.load)?.does === 'holds');
    near.hover(MIDDLE, 1.3, -0.6);
    near.until(() => loadOf(near.world, mine(near.world)) !== undefined, 8);
    expect(loadOf(near.world, mine(near.world))?.entity).toBe(near.load);

    const far = await scene();
    far.until(() => rigging(far.world, far.load)?.does === 'holds');
    // Too far to the right of her: it has to go left.
    far.hover(MIDDLE, 5.5);
    far.sim.advance(8);
    expect(loadOf(far.world, mine(far.world))).toBeUndefined();
    expect(far.wants[0]).toBe('left');
    const p = dagny(far.world);
    const stand = camp(far.world, STAND.x, STAND.z);
    expect(Math.hypot(p.x - stand.x, p.z - stand.z)).toBeLessThan(3);
  });

  it('puts the pole into the ground for one that lands, and kneels beside it', async () => {
    const { sim, world, load, until } = await scene();
    until(() => rigging(world, load)?.does === 'holds');
    const at = camp(world, 4.4, STAND.z - 3);
    parkAt(sim, at.x, at.z, at.heading);
    until(() => loadOf(world, mine(world)) !== undefined, 20);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
    expect(poleOf(world, POLE)?.has).toBeNull();
    sim.advance(1);
    expect(dagny(world).tool).toBeNull();
    expect(rigging(world, load)).toBeUndefined();
  });

  it('lets go of everything when it is called off', async () => {
    const { sim, world, load, until } = await scene();
    until(() => rigging(world, load)?.does === 'holds');
    sim.advance(1);
    rigOff(world, load);
    const p = dagny(world);
    expect([p.tool, p.hammer, p.works, p.hand]).toEqual([null, null, null, null]);
    const slung = world.need(load, Slung);
    expect(slung.held).toBe(false);
    expect(Math.abs(slung.ring.y - world.need(load, Body).p.y)).toBeLessThan(0.8);
    // It stands before her, not where she stands.
    const pole = poleOf(world, POLE)!;
    expect(pole.has).toBeNull();
    expect(Math.hypot(pole.x - p.x, pole.z - p.z)).toBeGreaterThan(0.3);
  });

  it('goes on in a saved game', async () => {
    const { sim, world, load, until } = await scene();
    until(() => rigging(world, load)?.does === 'holds');
    sim.advance(1);
    const again = await scene(JSON.parse(JSON.stringify(sim.save())) as SaveData);
    expect(rigging(again.world, again.load)?.does).toBe('holds');
    again.hover(MIDDLE);
    again.until(() => loadOf(again.world, mine(again.world)) !== undefined, 8);
    expect(loadOf(again.world, mine(again.world))?.entity).toBe(again.load);
  });
});
