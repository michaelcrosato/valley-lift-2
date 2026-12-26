import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { defineSim, quatToHeading, type SimFeature, type Simulation } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { SIGHTS, type Spot } from './api.ts';
import { Parked } from './parked.ts';

const FRAME = 1 / 30;
let features: SimFeature[];
let sim: Simulation;
let view: Parked;
/** Two people in the grass, or nobody. */
let small: Spot | undefined;
beforeAll(async () => {
  // Entries come in the order of the alphabet, and this one is not to be outdone by whoever loads the first job.
  const meeting = defineSim({ id: 'a-meeting', content: [SIGHTS.entry('meeting', () => small)] });
  features = [meeting, ...(await allFeatures())];
});
beforeEach(async () => {
  small = undefined;
  sim = await startSim(features);
  view = new Parked();
});

/** So many seconds of the game, with the camera watching. */
const watch = (seconds: number, own = false, fly?: () => void): void => {
  for (let t = 0; t < seconds; t += FRAME) {
    fly?.();
    sim.advance(FRAME);
    view.step(sim.world, playerCraft(sim.world)!, FRAME, own);
  }
};

describe('the camera at a parked helicopter', () => {
  it('stays behind the tail while there is nothing to see', () => {
    watch(8);
    expect(view.swing).toBe(0);
  });

  it('goes round to the side somebody works at', () => {
    playerCraft(sim.world)!.craft.condition = 0.6;
    watch(8);
    // The panels are on the left.
    expect(view.swing).toBeGreaterThan(0.6);
  });

  it('has an eye for what is only nice to look at while nobody is at work', () => {
    const { world } = sim;
    const { craft, entity } = playerCraft(world)!;
    const { p, q } = world.need(entity, Body);
    small = { ...fromSite({ x: p.x, z: p.z, heading: quatToHeading(q) }, 6, -1), idle: true };
    watch(8);
    expect(view.swing).toBeLessThan(-0.6);
    // The panels that are loose are on the left.
    craft.condition = 0.6;
    watch(8);
    expect(view.swing).toBeGreaterThan(0.6);
  });

  it('shows the loading, and is behind the tail again before the skids leave the ground', () => {
    let widest = 0;
    const lifts: number[] = [];
    sim.listen((e) => {
      if (e.type === 'flight:liftoff') lifts.push(view.swing);
    });
    const pilot = new Autopilot(byCommand(sim));
    for (let i = 0; i < 90 && lifts.length === 0; i++) {
      watch(1, false, () => {
        pilot.work();
      });
      widest = Math.min(widest, view.swing);
    }
    expect(widest).toBeLessThan(-0.6);
    expect(lifts).toHaveLength(1);
    expect(Math.abs(lifts[0]!)).toBeLessThan(0.12);
  });

  it('looks over the machine at people who are far off, wherever they are', () => {
    const { world } = sim;
    const { p, q } = world.need(playerCraft(world)!.entity, Body);
    const at = { x: p.x, z: p.z, heading: quatToHeading(q) };
    // At the door on the left first, and it shows that side.
    small = fromSite(at, -2.5, -1);
    watch(6);
    expect(view.swing).toBeGreaterThan(0.8);
    expect(view.over).toBe(0);
    // Out into the field on the left: from here on it stands on the right and looks to the left.
    small = fromSite(at, -30, -8);
    watch(9);
    expect(view.swing).toBeCloseTo(-Math.atan2(30, 8), 1);
    expect(view.over).toBeGreaterThan(0.95);
    // One of them comes back a part of the way. That is no reason to go round again.
    small = fromSite(at, -9, 0);
    watch(3);
    expect(view.swing).toBeLessThan(-1.2);
    // Behind the tail they go from one side to the other, and it does not turn right round after them.
    small = fromSite(at, -4, 30);
    watch(8);
    const there = view.swing;
    small = fromSite(at, 4, 30);
    watch(1);
    expect(Math.abs(view.swing - there)).toBeLessThan(0.2);
    // Whoever wants to fly has it behind the tail again.
    small = undefined;
    playerCraft(world)!.craft.stick.climb = 1;
    for (let i = 0; i < 60; i++) view.step(world, playerCraft(world)!, FRAME, false);
    expect(Math.abs(view.swing)).toBeLessThan(0.05);
  });

  it('walks up to people, round the machine and not through it, and is back before you fly', () => {
    const { world } = sim;
    const you = playerCraft(world)!;
    const { p, q } = world.need(you.entity, Body);
    const at = { x: p.x, z: p.z, heading: quatToHeading(q) };
    const ground = world.use(Ground);
    const top = (x: number, z: number): number => ground.top(x, z);
    // Ahead of the nose, watched from the left of it. The camera begins far behind, a little to the right.
    small = { ...fromSite(at, 0, -10.6), from: fromSite(at, -2.4, -4.5) };
    const behind = fromSite(at, 1, 14);
    const eye = { x: 0, y: 0, z: 0 };
    const to = { x: 0, y: 0, z: 0 };
    let nearest = Infinity;
    const look = (): void => {
      Object.assign(eye, { x: behind.x, y: p.y + 3, z: behind.z });
      Object.assign(to, { x: p.x, y: p.y, z: p.z });
      view.approach(eye, to, p, top);
      nearest = Math.min(nearest, Math.hypot(eye.x - p.x, eye.z - p.z));
    };
    watch(7, false, look);
    expect(view.close).toBeGreaterThan(0.98);
    expect(Math.hypot(eye.x - small.from!.x, eye.z - small.from!.z)).toBeLessThan(0.3);
    expect(eye.y - top(eye.x, eye.z)).toBeCloseTo(1.62, 1);
    expect(nearest).toBeGreaterThan(5);
    // They walk off, and it looks after them without a jolt.
    const { x, z } = to;
    small = { ...small, ...fromSite(at, 3, -11) };
    watch(FRAME);
    look();
    expect(Math.hypot(to.x - x, to.z - z)).toBeLessThan(0.4);
    watch(3, false, look);
    expect(Math.hypot(to.x - small.x, to.z - small.z)).toBeLessThan(0.1);
    // One of them climbs up something, and it looks up at them.
    const { y } = to;
    small = { ...small, up: 4 };
    watch(4, false, look);
    expect(to.y - y).toBeCloseTo(4, 1);
    you.craft.stick.climb = 0.6;
    for (let t = 0; t < 1; t += FRAME) view.step(world, you, FRAME, false);
    expect(view.close).toBeLessThan(0.1);
  });

  it('goes to another place by way of the machine, and never jumps there', () => {
    const { world } = sim;
    const { p, q } = world.need(playerCraft(world)!.entity, Body);
    const at = { x: p.x, z: p.z, heading: quatToHeading(q) };
    const top = (x: number, z: number): number => world.use(Ground).top(x, z);
    const behind = fromSite(at, 0, 14);
    const was = { x: NaN, z: NaN };
    let jump = 0;
    const look = (): void => {
      const eye = { x: behind.x, y: p.y + 3, z: behind.z };
      view.approach(eye, { x: p.x, y: p.y, z: p.z }, p, top);
      if (!Number.isNaN(was.x)) jump = Math.max(jump, Math.hypot(eye.x - was.x, eye.z - was.z));
      Object.assign(was, { x: eye.x, z: eye.z });
    };
    small = { ...fromSite(at, -20, -26), from: fromSite(at, -14, -20) };
    watch(9, false, look);
    expect(Math.hypot(was.x - small.from!.x, was.z - small.from!.z)).toBeLessThan(0.6);
    small = { ...fromSite(at, 30, -20), from: fromSite(at, 22, -14) };
    watch(16, false, look);
    expect(Math.hypot(was.x - small.from!.x, was.z - small.from!.z)).toBeLessThan(0.6);
    // At most 45 m/s, in the middle of the way.
    expect(jump).toBeLessThan(1.5);
  });

  it('leaves the view where the player has turned it', () => {
    playerCraft(sim.world)!.craft.condition = 0.6;
    watch(8, true);
    expect(view.swing).toBe(0);
    watch(8);
    const { swing } = view;
    watch(8, true);
    expect(view.swing).toBeCloseTo(swing, 1);
  });
});
