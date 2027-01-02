/** Somebody who walks up and hangs a load into the hook. */
import { describe, expect, it } from 'vitest';
import { defineSim, type Entity, type SaveData, type Simulation, type World } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { addLoad, loadOf, LOADS, Slung } from '#features/hook/api.ts';
import { engage, findPerson, letGo } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { reel } from '#features/wire/reel.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { rigging, rigOff, rigOn } from './api.ts';

const KIND = 'reel';
const camp = (world: World, x: number, z: number): { x: number; z: number; heading: number } =>
  standAt(world.define(PLACES, 'larkspur'), { x, z, turn: 0 });

interface Scene {
  readonly sim: Simulation;
  readonly load: Entity;
  readonly heard: string[];
  /** Metres that were missing. */
  readonly gaps: number[];
}
/** The helicopter on its pad, and a drum so far to its left. */
const scene = async (x: number, z: number, save?: SaveData): Promise<Scene> => {
  const all = await allFeatures();
  const drum = defineSim({ id: 'drum', requires: ['hook'], content: [...reel] });
  const some = [...only(all, 'rig', 'larkspur', 'dagny'), drum];
  const sim = await startSim(some, save ? { save } : {});
  const { world } = sim;
  const heard: string[] = [];
  const gaps: number[] = [];
  sim.listen((e) => {
    if (/^(rig|hook):/.test(e.type)) heard.push(e.type);
    if (e.type === 'rig:short') gaps.push(e.data.by);
  });
  if (save) return { sim, heard, gaps, load: [...world.query(Slung)][0]![0] };
  sim.advance(1);
  const at = camp(world, x, z);
  const { y } = world.need(playerCraft(world)!.entity, Body).p;
  const load = addLoad(world, KIND, { x: at.x, y: y - 1.7, z: at.z }, at.heading);
  engage(world, 'dagny', 'test');
  rigOn(world, { who: 'dagny', by: 'test', load });
  return { sim, load, heard, gaps };
};
const mine = (world: World): Entity => playerCraft(world)!.entity;
const until = (sim: Simulation, done: () => boolean, most = 60): number => {
  const from = sim.world.time;
  while (!done() && sim.world.time - from < most) sim.advance(0.1);
  return sim.world.time - from;
};

describe('somebody who hangs a load up', () => {
  it('fetches the ring, kneels by the helicopter and hangs it in', async () => {
    const { sim, load, heard } = await scene(-4.6, 1);
    const { world } = sim;
    const took = until(sim, () => loadOf(world, mine(world)) !== undefined);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
    // She stands in the tent when it begins.
    expect(took).toBeLessThan(16);
    expect(heard.filter((e) => e !== 'hook:set')).toEqual(['rig:took', 'hook:hooked']);
    sim.advance(1);
    expect(heard.at(-1)).toBe('rig:on');
    expect(rigging(world, load)).toBeUndefined();
    const dagny = findPerson(world, 'dagny')!;
    expect(dagny.hand).toBeNull();
    // Beside it, not under it.
    const { p } = world.need(mine(world), Body);
    expect(Math.hypot(dagny.x - p.x, dagny.z - p.z)).toBeGreaterThan(1.3);
    letGo(world, 'dagny', 'test');
  });

  it('says so once when the line does not get that far, and comes when it does', async () => {
    const { sim, load, heard, gaps } = await scene(-9, 1);
    const { world } = sim;
    sim.advance(20);
    expect(heard.filter((e) => e === 'rig:short')).toHaveLength(1);
    expect(gaps[0]).toBeGreaterThan(2);
    expect(gaps[0]).toBeLessThan(3.5);
    expect(loadOf(world, mine(world))).toBeUndefined();
    const at = camp(world, -4.4, 1);
    hoverAt(sim, at.x, at.z, 0, at.heading);
    until(sim, () => loadOf(world, mine(world))?.entity === load);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
  });

  it('puts the ring down when it takes off, and begins again when it is back', async () => {
    const { sim, load } = await scene(-4.6, 1);
    const { world } = sim;
    const slung = world.need(load, Slung);
    until(sim, () => slung.held);
    const at = camp(world, 0, 0);
    hoverAt(sim, at.x, at.z, 9, at.heading);
    sim.advance(1);
    expect(slung.held).toBe(false);
    expect(findPerson(world, 'dagny')!.hand).toBeNull();
    // It lies on the ground again, within the length of its line.
    const { p } = world.need(load, Body);
    expect(Math.abs(slung.ring.y - p.y)).toBeLessThan(0.8);
    expect(Math.hypot(slung.ring.x - p.x, slung.ring.z - p.z)).toBeLessThan(world.define(LOADS, KIND).line);
    hoverAt(sim, at.x, at.z, 0, at.heading);
    until(sim, () => loadOf(world, mine(world)) !== undefined);
    expect(loadOf(world, mine(world))?.entity).toBe(load);
  });

  it('puts the ring down when somebody is told not to, and goes home', async () => {
    const { sim, load } = await scene(-4.6, 1);
    const { world } = sim;
    const slung = world.need(load, Slung);
    until(sim, () => slung.held);
    sim.advance(0.8);
    rigOff(world, load);
    letGo(world, 'dagny', 'test');
    const { p } = world.need(load, Body);
    expect(slung.held).toBe(false);
    expect(Math.abs(slung.ring.y - p.y)).toBeLessThan(0.8);
    sim.advance(20);
    const dagny = findPerson(world, 'dagny')!;
    expect(dagny.hand).toBeNull();
    expect(dagny.busy).toBeNull();
    expect(loadOf(world, mine(world))).toBeUndefined();
    const { x, z } = dagny;
    const radio = world.define(PLACES, 'larkspur').spots!['radio']!;
    const at = camp(world, radio.x, radio.z);
    expect(Math.hypot(x - at.x, z - at.z)).toBeLessThan(1);
  });

  it('goes on where it was in a saved game', async () => {
    const { sim, load } = await scene(-4.6, 1);
    until(sim, () => sim.world.need(load, Slung).held);
    sim.advance(0.6);
    const again = await scene(0, 0, JSON.parse(JSON.stringify(sim.save())) as SaveData);
    const { world } = again.sim;
    until(again.sim, () => loadOf(world, mine(world)) !== undefined);
    expect(loadOf(world, mine(world))?.entity).toBe(again.load);
  });
});
