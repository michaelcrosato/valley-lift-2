import { beforeAll, describe, expect, it } from 'vitest';
import {
  quatToHeading,
  unrotate3,
  vec3,
  type Entity,
  type SaveData,
  type SimFeature,
  type Simulation,
} from '#kernel/index.ts';
import { nearestRiver } from '#world/river.ts';
import { HULL, FERRY } from '#features/ferry/api.ts';
import { Ground } from '#features/ground/api.ts';
import { addLoad } from '#features/hook/api.ts';
import { Body } from '#features/physics/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { climbOff, climbOn, engage, findPerson, letGo, paceTo, standsOn, type PersonData } from './api.ts';

const WHO = 'dagny';
const BY = 'a test';
let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
}, 60_000);

interface Out {
  readonly sim: Simulation;
  readonly hull: Entity;
  readonly p: () => PersonData;
  /** Where they are, in the axes of what they stand on. */
  readonly own: () => { x: number; y: number; z: number };
}
const look = (sim: Simulation, hull: Entity): Out => ({
  sim,
  hull,
  p: () => findPerson(sim.world, WHO)!,
  own: () => {
    const { p, q } = sim.world.need(hull, Body);
    const who = findPerson(sim.world, WHO)!;
    return unrotate3(vec3(), q, vec3(who.x - p.x, who.y! - p.y, who.z - p.z));
  },
});
/** Somebody stands beside a hull that drifts on the river, and climbs in. */
const aboard = async (): Promise<Out> => {
  const sim = await startSim(features);
  const { sample } = nearestRiver(850, -700);
  const at = vec3(sample.x, sample.level - 0.12, sample.z);
  const out = look(sim, addLoad(sim.world, FERRY, at, Math.atan2(-sample.dx, sample.dz)));
  sim.advance(0.2);
  const p = engage(sim.world, WHO, BY)!;
  Object.assign(p, { x: at.x + 2.4, z: at.z, y: at.y + 0.3, way: [] });
  climbOn(sim.world, p, out.hull, { x: 0.4, z: 1, turn: 0 }, HULL.deck);
  return out;
};

describe('somebody on boards that float', () => {
  it('climbs over the side and stands', async () => {
    const { sim, hull, p, own } = await aboard();
    expect(standsOn(p(), hull)).toBe(false);
    let high = 0;
    for (let i = 0; i < 40; i++) {
      sim.advance(0.1);
      high = Math.max(high, own().y);
    }
    expect(high, 'over the side, not through it').toBeGreaterThan(HULL.sides - 0.05);
    expect(standsOn(p(), hull)).toBe(true);
    const { x, y, z } = own();
    expect(Math.hypot(x - 0.4, z - 1)).toBeLessThan(0.01);
    expect(y).toBeCloseTo(HULL.deck, 2);
  }, 30_000);

  it('goes where the river takes her, without moving a foot', async () => {
    const { sim, p, own } = await aboard();
    sim.advance(4);
    const from = { x: p().x, z: p().z };
    const was = own();
    sim.advance(10);
    expect(Math.hypot(p().x - from.x, p().z - from.z)).toBeGreaterThan(15);
    expect(Math.hypot(own().x - was.x, own().z - was.z)).toBeLessThan(0.01);
    // Legs walk by what lies behind them since the last moment.
    expect(Math.hypot(p().x - p().x0, p().z - p().z0)).toBeLessThan(1e-4);
  }, 30_000);

  it('walks up and down on her, and turns', async () => {
    const { sim, hull, p, own } = await aboard();
    sim.advance(4);
    const to = { x: -0.6, z: -1.6, turn: Math.PI / 2 };
    let t = 0;
    for (; t < 10 && !paceTo(p(), to); t += 0.1) sim.advance(0.1);
    expect(t).toBeGreaterThan(2);
    expect(t).toBeLessThan(6);
    expect(Math.hypot(own().x - to.x, own().z - to.z)).toBeLessThan(0.05);
    const turned = p().heading - quatToHeading(sim.world.need(hull, Body).q);
    expect(Math.cos(turned - to.turn)).toBeGreaterThan(0.99);
  }, 30_000);

  it('steps off onto the land, and walks on by themselves', async () => {
    const { sim, p } = await aboard();
    sim.advance(4);
    // To dry land, however far that is: what counts is where one ends up.
    const { sample } = nearestRiver(p().x, p().z);
    const to = { x: p().x - sample.dz * 24, z: p().z + sample.dx * 24, heading: 1 };
    climbOff(sim.world, p(), to);
    sim.advance(16);
    expect(p().deck).toBeUndefined();
    expect(p().y).toBeNull();
    expect(sim.world.use(Ground).height(p().x, p().z)).toBeGreaterThan(sample.level - 3);
    letGo(sim.world, WHO, BY);
    sim.advance(5);
    expect(p().deck).toBeUndefined();
  }, 30_000);

  it('is still on her after a save, in the middle of a step too', async () => {
    const { sim, hull } = await aboard();
    for (const wait of [0.5, 4]) {
      sim.advance(wait);
      const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
      const again = await startSim(features, { save });
      sim.advance(3);
      again.advance(3);
      expect(findPerson(again.world, WHO)).toEqual(findPerson(sim.world, WHO));
      expect(standsOn(findPerson(again.world, WHO)!, hull)).toBe(true);
    }
  }, 30_000);
});
