/** What is left of the road over Six Arch, as a place to land and to stand on. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { hoverAt, slingOn } from '#app/debug/hover.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { Guide, Hanging, perchedOn, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { loadOf } from '#features/hook/api.ts';
import { board, engage, leave, walkTo, type PersonData } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow } from '../../../tests/support/journey.ts';
import { BRIDGE, COPING, inBridge, ROAD } from './bridge.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** Room for a helicopter, on the side of the camp: here it stands with its nose to the gap. */
const SPOT = { x: 1.3, z: 36 };

const start = async (height: number, x = SPOT.x, z = SPOT.z): Promise<Simulation> => {
  const sim = await startSim(features);
  const at = inBridge(x, z);
  hoverAt(sim, at.x, at.z, height, BRIDGE.heading);
  return sim;
};
const own = (p: Readonly<{ x: number; z: number }>): { x: number; z: number } => toSite(BRIDGE, p.x, p.z);

/** Lets the autopilot go about something until it is done, and says whether it was. */
const until = (sim: Simulation, pilot: Autopilot, done: () => boolean, most = 60): boolean => {
  for (let t = 0; t < most; t += 0.05) {
    if (done()) return true;
    pilot.fly();
    sim.advance(0.05);
  }
  return done();
};

describe('the deck of Six Arch', () => {
  it('carries a helicopter, and lets it go again', async () => {
    const sim = await start(14);
    const log = follow(sim);
    const { craft, entity } = playerCraft(sim.world)!;
    const body = sim.world.need(entity, Body);
    const pilot = new Autopilot(byCommand(sim));
    pilot.goal = { ...inBridge(SPOT.x, SPOT.z), land: true, heading: BRIDGE.heading };
    expect(until(sim, pilot, () => craft.read.landed)).toBe(true);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: -1 });
    sim.advance(6);
    expect(body.p.y - ROAD).toBeGreaterThan(1.6);
    expect(body.p.y - ROAD).toBeLessThan(1.85);
    expect(craft.read.height).toBeLessThan(0.1);
    expect(craft.condition).toBe(1);
    const hits = log.flatMap((e) => (e.type === 'physics:hit' && e.data.entity === entity ? [e.data] : []));
    expect(hits.some(({ against }) => against !== 'building')).toBe(false);

    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0.6 });
    sim.advance(5);
    expect(craft.read.landed).toBe(false);
    expect(craft.read.height).toBeGreaterThan(4);
  });

  it('lets a skid rest on its wall, while somebody talks the helicopter in', async () => {
    const [x, z] = [COPING.off + 1.15, -48];
    const sim = await start(1, x + 5, z + 3);
    const { world } = sim;
    const { craft, entity } = playerCraft(world)!;
    const body = world.need(entity, Body);
    body.p.y = COPING.y + 6;
    const mark = { ...inBridge(x, z), heading: BRIDGE.heading };
    world.add(entity, Guide, { by: 'test', ...mark, y: COPING.y + 1.74 });
    const pilot = new Autopilot(byCommand(sim));
    pilot.goal = { ...mark, land: false, perch: COPING.y };
    const rests = (): boolean => perchedOn(world, craft, body) === -1;
    expect(until(sim, pilot, rests, 40)).toBe(true);
    // From here on it is all in not doing anything. A few times it may lift off for a moment.
    let on = 0;
    for (let t = 0; t < 20; t += 0.05) {
      pilot.fly();
      sim.advance(0.05);
      if (rests()) on += 0.05;
      expect(Math.abs(own(body.p).x - x)).toBeLessThan(0.6);
    }
    expect(on).toBeGreaterThan(17);
    expect(craft.wrecked).toBe(false);
    expect(craft.condition).toBe(1);

    pilot.goal = { ...inBridge(x + 60, z), land: false };
    expect(until(sim, pilot, () => own(body.p).x > x + 30, 30)).toBe(true);
    expect(perchedOn(world, craft, body)).toBe(0);
    expect(craft.condition).toBe(1);
  });

  it('gives half a cushion to a rotor that hangs half over the edge', async () => {
    // How much power it takes to hold still, just above the deck and beside its end.
    const takes = async (z: number): Promise<number> => {
      const sim = await start(1, 0, z);
      sim.advance(5);
      return playerCraft(sim.world)!.craft.read.torque;
    };
    const [middle, edge] = [await takes(40), await takes(24)];
    expect(edge).toBeGreaterThan(middle * 1.03);
  });

  it('is somewhere to get out, and nobody walks off it', async () => {
    const sim = await start(0);
    const { world } = sim;
    const { craft, entity } = playerCraft(world)!;
    craft.engine = 'off';
    sim.advance(1);
    const p: PersonData = engage(world, 'emil', 'try')!;
    const by = own(world.need(entity, Body).p);
    Object.assign(p, { ...inBridge(by.x - 2.2, by.z), y: ROAD });
    board(p, entity);
    sim.advance(10);
    expect(p.aboard?.inside).toBe(1);
    leave(p);
    sim.advance(6);
    expect(p.aboard).toBeNull();
    expect(p.y).toBe(ROAD);

    // To the very edge and back past the helicopter, to where a barrier stands.
    for (const goal of [
      { x: -2, z: 25 },
      { x: -2.2, z: 46 },
      { x: 2.6, z: 27 },
    ]) {
      walkTo(world, p, inBridge(goal.x, goal.z));
      for (let t = 0; t < 40; t += 0.25) {
        sim.advance(0.25);
        const at = own(p);
        expect(Math.abs(at.x)).toBeLessThan(BRIDGE.width / 2);
        expect(at.z).toBeGreaterThan(23.6);
        expect(p.y).toBe(ROAD);
      }
      const at = own(p);
      expect(Math.hypot(at.x - goal.x, at.z - goal.z)).toBeLessThan(0.7);
    }
  });

  it('has an edge that nobody goes over, wherever they are sent', async () => {
    const sim = await start(0);
    const { world } = sim;
    const { craft, entity } = playerCraft(world)!;
    craft.engine = 'off';
    sim.advance(1);
    const p: PersonData = engage(world, 'emil', 'try')!;
    for (const [x, z] of [
      [-9, 27],
      [2, 12],
    ] as const) {
      Object.assign(p, { ...inBridge(-2, 28), y: ROAD });
      walkTo(world, p, inBridge(x, z));
      sim.advance(12);
      expect(p.y).toBe(ROAD);
      expect(own(p).z).toBeGreaterThan(23.5);
    }
    // Not even out of a door that is over nothing.
    const at = inBridge(-2.3, 30);
    hoverAt(sim, at.x, at.z, 0, BRIDGE.heading);
    craft.engine = 'off';
    Object.assign(p, { ...inBridge(0.2, 29), y: ROAD });
    board(p, entity);
    sim.advance(12);
    expect(p.aboard?.inside).toBe(1);
    leave(p, inBridge(-9, 29));
    sim.advance(6);
    expect(p.aboard).toBeNull();
    expect(p.y).toBe(ROAD);
  });

  it('leads onto the road at both ends, for people and for wheels', async () => {
    const sim = await start(0);
    const { world } = sim;
    const ground = world.use(Ground);
    playerCraft(world)!.craft.engine = 'off';
    sim.advance(1);
    const p: PersonData = engage(world, 'emil', 'try')!;
    /** So many degrees round the bend at one end, in the middle of the road. */
    const round = (end: 0 | 1, degrees: number): { x: number; z: number } => {
      const b = BRIDGE.bends[end]!;
      const side = Math.sign(b.x);
      const a = (degrees * Math.PI) / 180;
      return { x: b.x - side * b.radius * Math.cos(a), z: b.z + side * b.radius * Math.sin(a) };
    };
    for (const end of [0, 1] as const) {
      // Nothing to trip over where the deck ends in the land.
      let last = ROAD;
      for (let a = 0; a < 75; a += 1) {
        const at = round(end, a);
        const { x, z } = inBridge(at.x, at.z);
        const y = ground.top(x, z, last);
        expect(Math.abs(y - last)).toBeLessThan(0.2);
        last = y;
      }
      // Past the blocks that stop a lorry, and round the bend. Nobody takes the short way, which is through the air.
      Object.assign(p, { ...inBridge(0, end ? 42 : -66), y: ROAD });
      const goal = round(end, 70);
      walkTo(world, p, inBridge(goal.x, goal.z));
      const { width } = BRIDGE;
      for (let t = 0; t < 60; t += 0.25) {
        sim.advance(0.25);
        const at = own(p);
        expect(p.y ?? ground.height(p.x, p.z)).toBeGreaterThan(BRIDGE.deck - 0.5);
        const b = BRIDGE.bends[end]!;
        const far = Math.hypot(at.x - b.x, at.z - b.z);
        if (Math.abs(at.z) < Math.abs(b.z)) expect(Math.abs(at.x)).toBeLessThan(width / 2 - 0.3);
        else if (Math.sign(b.x) * (at.x - b.x) < 0) expect(far).toBeGreaterThan(b.radius - width / 2 + 0.3);
      }
      const at = own(p);
      expect(Math.hypot(at.x - goal.x, at.z - goal.z)).toBeLessThan(0.7);
      expect(p.y).toBeNull();
    }
  });

  it('carries what hangs under a helicopter, and holds it when it is let go', async () => {
    const sim = await start(18, -1.2, 31);
    const { world } = sim;
    const { entity } = playerCraft(world)!;
    slingOn(sim, 'reel');
    const pilot = new Autopilot(byCommand(sim));
    // Where the job with the wire has it set down, which is as near to the wall as anybody should try.
    pilot.goal = { ...inBridge(-1.2, 31), land: false, set: true, heading: BRIDGE.heading };
    const { entity: load } = loadOf(world, entity)!;
    expect(until(sim, pilot, () => loadOf(world, entity) === undefined, 90)).toBe(true);
    sim.advance(3);
    const b = world.need(load, Body);
    expect(Math.abs(b.p.y - ROAD)).toBeLessThan(0.2);
    const at = own(b.p);
    expect(Math.hypot(at.x + 1.2, at.z - 31)).toBeLessThan(2);
    expect(world.get(entity, Hanging)).toBeUndefined();
  });

  it('keeps the rotor out of the flagpole while a load is set down beside it', async () => {
    const sim = await start(18, -2, -31.3);
    const { world } = sim;
    const { craft, entity } = playerCraft(world)!;
    slingOn(sim, 'reel');
    const log = follow(sim);
    // It takes a while to find out how the wind blows here. Then straight down and never up again, the way somebody does it
    // who only has eyes for the load.
    sim.advance(8);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: -1 });
    sim.advance(40);
    expect(world.get(entity, Hanging)?.low).toBeLessThan(0.1);
    expect(craft.wrecked).toBe(false);
    expect(craft.condition).toBe(1);
    // Six metres and a half of line, and a little more than two of them loose.
    const above = world.need(entity, Body).p.y - ROAD;
    expect(above).toBeGreaterThan(6.4);
    expect(above).toBeLessThan(8);
    expect(log.some((e) => e.type === 'flight:impact')).toBe(false);
  });
});
