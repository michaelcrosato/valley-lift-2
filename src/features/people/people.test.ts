/** People in the real valley: on their feet, at work, and in the seat beside you. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { cartAt } from '#features/cargo/api.ts';
import { playerCraft } from '#features/flight/api.ts';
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
    sim.advance(16);
    sim.send('jobs:accept', {});
    const cart = cartAt(world, 'larkspur');
    let alone = 0;
    until(
      () => playerCraft(world)!.craft.load > 0,
      40,
      () => {
        if (cart.crew.length === 0) {
          expect(cart.u).toBe(0);
          expect(cart.crate).toBeNull();
          alone++;
        } else expect(dagny.push).toBe(true);
      },
    );
    // It took her a few seconds to walk over.
    expect(alone / 120).toBeGreaterThan(3);
    expect(alone / 120).toBeLessThan(14);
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
