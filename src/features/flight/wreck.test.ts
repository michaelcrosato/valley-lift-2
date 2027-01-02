/** How a helicopter comes down once it cannot fly any more. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, World } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { crash, playerCraft, type CrashCause } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { startLab, type Lab } from '../../../tests/support/lab.ts';

/** The blades kick it to a side nobody can foresee, so every one of these is tried with several. */
const WAYS = [0, 1, 2, 3, 4, 5, 6, 7];
const kickedThe = (way: number, world: World): void => {
  for (let i = 0; i < way; i++) world.rng('flight').next();
};
const wreck = (lab: Lab, cause: CrashCause, way: number): void => {
  const { world } = lab.sim;
  kickedThe(way, world);
  crash(world, playerCraft(world)!.entity, lab.craft, cause);
};
const blows = (lab: Lab): number[] =>
  lab.events.filter((e) => e.type === 'flight:impact').map((e) => e.data.speed as number);
/** Seconds until it hits something, or -1. */
const falls = (lab: Lab, most: number): number => {
  for (let t = 0; t < most; t += 0.1) {
    if (blows(lab).length > 0) return t;
    lab.fly(0.1, { climb: 1 });
  }
  return -1;
};
const still = (lab: Lab): boolean => Math.hypot(lab.body.v.x, lab.body.v.y, lab.body.v.z) < 0.15;

describe('a wreck', () => {
  it.each(WAYS)('drops when its blades are gone, whatever the pilot does (%i)', async (way) => {
    const lab = await startLab({ height: 20 });
    wreck(lab, 'tree', way);
    const t = falls(lab, 6);
    // 20 metres take a stone two seconds.
    expect(t).toBeGreaterThan(1.6);
    expect(t).toBeLessThan(2.8);
    // Its tail may touch first. What counts comes right after.
    lab.fly(0.4);
    expect(Math.max(...blows(lab))).toBeGreaterThan(8);
  });

  it.each(WAYS)('digs in where it comes down fast, and stays above the ground (%i)', async (way) => {
    const lab = await startLab({ height: 12 });
    lab.body.v.z = -38;
    wreck(lab, 'wire', way);
    expect(falls(lab, 6)).toBeGreaterThan(0);
    const from = lab.body.p.z;
    lab.fly(8);
    expect(still(lab)).toBe(true);
    expect(from - lab.body.p.z).toBeGreaterThan(12);
    expect(from - lab.body.p.z).toBeLessThan(90);
    expect(lab.body.p.y - 60).toBeGreaterThan(0.3);
    expect(lab.body.p.y - 60).toBeLessThan(2.4);
  });

  it.each(WAYS)('says each time it hits something, but never twice for the same blow (%i)', async (way) => {
    const lab = await startLab({ height: 25 });
    lab.body.v.x = 20;
    wreck(lab, 'building', way);
    let last = -1;
    let hard = 0;
    lab.sim.listen((e) => {
      if (e.type !== 'flight:impact') return;
      // Unless the first was only a touch, and this is the real one.
      if (last >= 0 && e.data.speed < hard * 1.6) expect(lab.sim.world.time - last).toBeGreaterThan(0.29);
      last = lab.sim.world.time;
      hard = e.data.speed;
    });
    lab.fly(8);
    expect(blows(lab).length).toBeGreaterThan(0);
    expect(blows(lab).length).toBeLessThan(9);
  });
});

describe('a wreck in the river', () => {
  let features: readonly SimFeature[];
  beforeAll(async () => {
    features = await allFeatures();
  });

  it.each([0, 1, 2])('floats, goes under and comes to rest on the bed (%i)', async (way) => {
    const sim = await startSim(features);
    hoverAt(sim, -1260, 952, 6, 0, 0);
    const { world } = sim;
    const { entity, craft } = playerCraft(world)!;
    const body = world.need(entity, Body);
    const level = world.use(Ground).water(body.p.x, body.p.z)!;
    kickedThe(way, world);
    crash(world, entity, craft, 'rotor');
    // Six metres down, and a second and a half later it still floats.
    sim.advance(2.8);
    expect(Math.abs(body.v.y)).toBeLessThan(1.5);
    expect(body.p.y).toBeGreaterThan(level - 1);
    sim.advance(10);
    expect(Math.hypot(body.v.x, body.v.y, body.v.z)).toBeLessThan(0.3);
    expect(body.p.y).toBeLessThan(level - 1.2);
    expect(body.p.y).toBeGreaterThan(world.use(Ground).height(body.p.x, body.p.z) + 0.3);
  });
});
