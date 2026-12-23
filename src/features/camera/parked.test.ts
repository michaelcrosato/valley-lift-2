import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { playerCraft } from '#features/flight/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Parked } from './parked.ts';

const FRAME = 1 / 30;
let features: SimFeature[];
let sim: Simulation;
let view: Parked;
beforeAll(async () => {
  features = await allFeatures();
});
beforeEach(async () => {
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
