/** People in the real valley: on their feet, at work, and in the seat beside you. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  TICK,
  wrapAngle,
  type SaveData,
  type SimFeature,
  type Simulation,
  type World,
} from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { cartAt } from '#features/cargo/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow } from '../../../tests/support/journey.ts';
import { board, engage, findPerson, leave, letGo, seated, walkTo, type PersonData } from './api.ts';

let features: SimFeature[];
let sim: Simulation;
let world: World;
let dagny: PersonData;
beforeAll(async () => {
  features = await allFeatures();
});
beforeEach(async () => {
  sim = await startSim(features);
  ({ world } = sim);
  dagny = findPerson(world, 'dagny')!;
});

const camp = (): { x: number; z: number; heading: number } => world.define(PLACES, 'larkspur');
/** Runs until something is true, looking on at every tick. */
const until = (done: () => boolean, most: number, watch?: () => void): number => {
  const start = world.time;
  while (!done()) {
    if (world.time - start > most) throw new Error(`Nothing after ${most} s`);
    sim.tick();
    watch?.();
  }
  return world.time - start;
};
const craftAt = (): { x: number; z: number } => world.need(playerCraft(world)!.entity, Body).p;

describe('people', () => {
  it('stand where they live, and look at a helicopter nearby', () => {
    sim.advance(3);
    const spot = world.define(PLACES, 'larkspur').spots!.radio!;
    const at = toSite(camp(), dagny.x, dagny.z);
    expect(Math.hypot(at.x - spot.x, at.z - spot.z)).toBeLessThan(0.5);
    const c = craftAt();
    const toward = Math.atan2(c.x - dagny.x, dagny.z - c.z);
    expect(Math.cos(toward - dagny.heading)).toBeGreaterThan(0.95);
  });

  it('walk round the tents and never through them, or past the tail of the helicopter', () => {
    expect(engage(world, 'dagny', 'test')).toBe(dagny);
    // From the radio to behind the sleeping tent, and then to the truck on the far side of the pad.
    for (const [x, z] of [
      [-24, 9],
      [14, 1],
    ] as const) {
      walkTo(world, dagny, fromSite(camp(), x, z));
      const { solids } = world.define(PLACES, 'larkspur');
      until(
        () => dagny.way.length === 0,
        60,
        () => {
          const at = toSite(camp(), dagny.x, dagny.z);
          for (const s of solids!) {
            const q = toSite({ x: s.x, z: s.z, heading: (s.turn * Math.PI) / 180 }, at.x, at.z);
            const gap = Math.max(Math.abs(q.x) - s.size[0] / 2, Math.abs(q.z) - s.size[2] / 2);
            // She starts beside her desk, closer than she would pass anything else.
            expect(gap).toBeGreaterThan(0.1);
          }
          // The helicopter stands in the middle of the pad, its tail toward +z.
          expect(Math.abs(at.x) < 1.2 && at.z > -3.4 && at.z < 12.4).toBe(false);
        },
      );
      const end = toSite(camp(), dagny.x, dagny.z);
      expect(Math.hypot(end.x - x, end.z - z)).toBeLessThan(0.05);
    }
  });

  it('go back to what they were doing when they are let go', () => {
    // No work today.
    world.state(Jobs).quietUntil = Infinity;
    engage(world, 'dagny', 'test');
    expect(engage(world, 'dagny', 'somebody else')).toBeUndefined();
    walkTo(world, dagny, fromSite(camp(), 0, -14));
    sim.advance(12);
    letGo(world, 'dagny', 'somebody else');
    expect(dagny.busy).toBe('test');
    letGo(world, 'dagny', 'test');
    const spot = fromSite(camp(), -11.7, -7.4);
    until(() => Math.hypot(dagny.x - spot.x, dagny.z - spot.z) < 0.5, 25);
  });

  it('turn slowly with something wide at their side, and get there all the same', () => {
    expect(engage(world, 'dagny', 'test')).toBe(dagny);
    const start = toSite(camp(), dagny.x, dagny.z);
    dagny.wide = true;
    let quick = 0;
    let was = dagny.heading;
    const watch = (): void => {
      quick = Math.max(quick, Math.abs(wrapAngle(dagny.heading - was)));
      was = dagny.heading;
    };
    const there = { ...fromSite(camp(), start.x + 1, start.z + 4), heading: 2 };
    walkTo(world, dagny, there);
    until(() => dagny.way.length === 0, 20, watch);
    until(() => Math.abs(wrapAngle(dagny.heading - 2)) < 0.05, 6, watch);
    expect(quick).toBeGreaterThan(0);
    expect(quick).toBeLessThan(1.2 * TICK);
    expect(Math.hypot(dagny.x - there.x, dagny.z - there.z)).toBeLessThan(0.05);
    // And whoever lets them go takes it off their hands.
    letGo(world, 'dagny', 'test');
    expect(dagny.wide).toBe(false);
  });

  it('climb in, weigh what they weigh, come along and get out again', () => {
    const log = follow(sim);
    const { entity, craft } = playerCraft(world)!;
    const before = craft.load;
    engage(world, 'dagny', 'test');
    board(dagny, entity);
    until(() => seated(dagny, entity), 30);
    expect(craft.load - before).toBe(70);
    expect(craft.loadAt).toBeLessThan(-1);

    sim.send('flight:engine', { on: true });
    sim.advance(14);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0.6 });
    sim.advance(6);
    leave(dagny);
    sim.advance(2);
    // Nobody gets out in the air, whatever they were told.
    expect(craft.read.height).toBeGreaterThan(5);
    expect(seated(dagny, entity)).toBe(true);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: -0.4 });
    until(() => dagny.aboard === null, 40);
    expect(craft.read.landed).toBe(true);
    expect(craft.load - before).toBe(0);
    const c = craftAt();
    expect(Math.hypot(dagny.x - c.x, dagny.z - c.z)).toBeLessThan(2.6);
    expect(log.filter((e) => e.type.startsWith('people:b') || e.type === 'people:left')).toMatchObject([
      { type: 'people:boarded', data: { who: 'dagny' } },
      { type: 'people:left', data: { who: 'dagny', place: 'larkspur' } },
    ]);
  });

  it('keep out from under a rotor in the air', () => {
    sim.send('flight:engine', { on: true });
    sim.advance(14);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0.35 });
    sim.advance(4);
    // Slide over to where she stands.
    let nearest = Infinity;
    for (let i = 0; i < 140; i++) {
      const at = toSite(camp(), craftAt().x, craftAt().z);
      sim.send('flight:stick', {
        pitch: Math.max(-0.2, Math.min(0.2, (at.z + 7.4) * 0.03)),
        roll: Math.max(-0.2, Math.min(0.2, (-11.7 - at.x) * 0.03)),
        yaw: 0,
        climb: 0,
      });
      sim.advance(0.1);
      nearest = Math.min(nearest, Math.hypot(craftAt().x - dagny.x, craftAt().z - dagny.z));
    }
    const at = toSite(camp(), craftAt().x, craftAt().z);
    expect(Math.hypot(at.x + 11.7, at.z + 7.4)).toBeLessThan(6);
    expect(nearest).toBeGreaterThan(6.5);
  });

  it('push the cart: nothing moves until somebody is there', () => {
    until(() => world.state(Jobs).offer !== null, 20);
    const cart = cartAt(world, 'larkspur');
    let alone = 0;
    let was = 0;
    until(
      () => playerCraft(world)!.craft.load > 0,
      40,
      () => {
        if (cart.crew.length === 0) {
          expect(cart.u).toBe(0);
          expect(cart.crate).toBeNull();
          alone++;
        } else if (cart.shift === 0 && was === 0) expect(dagny.push).toBe(true);
        was = cart.shift;
      },
    );
    // It took her a few seconds to walk over.
    expect(alone / 120).toBeGreaterThan(3);
    expect(alone / 120).toBeLessThan(14);
  });

  it('wait for a lift when home is too far to walk', () => {
    sim.advance(1);
    const emil = findPerson(world, 'emil')!;
    emil.lives = { place: 'sorrel', home: 'shop' };
    const { x, z } = emil;
    sim.advance(10);
    expect(Math.hypot(emil.x - x, emil.z - z)).toBeLessThan(0.1);
  });

  it('keep watch from a bridge: they stay on it, and turn to whoever comes', () => {
    const ylva = findPerson(world, 'ylva')!;
    const { x, y, z } = ylva;
    expect(y).toBeGreaterThan(world.use(Ground).height(x, z) + 20);
    const { entity } = playerCraft(world)!;
    const body = world.need(entity, Body);
    // Up in the air beside the bridge, first on one side of her and then on the other.
    for (const [dx, dz] of [
      [-200, 60],
      [120, 160],
    ] as const) {
      Object.assign(body.p, { x: x + dx, y: y! + 15, z: z + dz });
      sim.advance(1.6);
      const toward = Math.atan2(body.p.x - ylva.x, ylva.z - body.p.z);
      expect(Math.cos(toward - ylva.heading)).toBeGreaterThan(0.9);
    }
    expect([ylva.x, ylva.y, ylva.z]).toEqual([x, y, z]);
  });

  it('are where they were in a saved game, in the middle of a step', async () => {
    engage(world, 'dagny', 'test');
    walkTo(world, dagny, fromSite(camp(), 14, 1));
    sim.advance(5);
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const again = await startSim(features, { save });
    expect(findPerson(again.world, 'dagny')).toEqual(dagny);
    sim.advance(5);
    again.advance(5);
    expect(findPerson(again.world, 'dagny')).toEqual(dagny);
  });
});
