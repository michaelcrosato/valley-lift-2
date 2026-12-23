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
  const meeting = defineSim({ id: 'meeting', content: [SIGHTS.entry('meeting', () => small)] });
  features = [...(await allFeatures()), meeting];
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
    you.craft.stick.climb = 0.6;
    for (let t = 0; t < 1; t += FRAME) view.step(world, you, FRAME, false);
    expect(view.close).toBeLessThan(0.1);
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
