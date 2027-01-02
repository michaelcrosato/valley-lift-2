/** Sheep and a helicopter, in the real fields of the valley. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import type { Fold } from '#world/flocks.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { Ground } from '#features/ground/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Flocks, middleOf } from './api.ts';
import type { Flock } from './flock.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** A big flock with level ground around it, and nobody else’s sheep next door. */
const pick = (sim: Simulation): Fold => {
  const { folds } = sim.world.use(Flocks);
  const ground = sim.world.use(Ground);
  const steep = (f: Fold): number =>
    Math.max(...[-60, 60].map((d) => Math.abs(ground.height(f.x + d, f.z) - ground.height(f.x, f.z))));
  return folds.filter((f) => f.count >= 12).reduce((a, b) => (steep(b) < steep(a) ? b : a));
};
const flockOf = (sim: Simulation, f: Fold): Flock => sim.world.use(Flocks).near.get(f.id)!;
const wait = (sim: Simulation, seconds: number): void => {
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
  for (let i = 0; i < seconds * 5; i++) sim.advance(0.2);
};

describe('sheep under a helicopter', () => {
  it('run when it comes low, and Dagny hears them on the radio', async () => {
    const sim = await startSim(features);
    const bolted: number[] = [];
    sim.listen((e) => {
      if (e.type === 'sheep:bolt') bolted.push(e.data.flock);
    });
    const f = pick(sim);
    hoverAt(sim, f.x + 45, f.z, 14);
    wait(sim, 8);
    const flock = flockOf(sim, f);
    expect(bolted).toContain(f.id);
    const m = middleOf(flock);
    expect(Math.hypot(m.x - f.x - 45, m.z - f.z)).toBeGreaterThan(50);
    wait(sim, 20);
    expect(said('dagny.sheep')(sim.world)).toBe(true);
    // They ran once. That they are still upset is not another fright.
    expect(bolted.filter((id) => id === f.id).length).toBeLessThanOrEqual(2);
  });

  it('go on eating when it stays high', async () => {
    const sim = await startSim(features);
    const f = pick(sim);
    hoverAt(sim, f.x, f.z, 115);
    wait(sim, 8);
    const flock = flockOf(sim, f);
    expect(flock.bolts).toBe(false);
    expect(flock.sheep.every((s) => s.speed < 1.2)).toBe(true);
    const m = middleOf(flock);
    expect(Math.hypot(m.x - f.x, m.z - f.z)).toBeLessThan(6);
  });

  it('are only there while somebody could see them', async () => {
    const sim = await startSim(features);
    const { near } = sim.world.use(Flocks);
    const f = pick(sim);
    hoverAt(sim, f.x, f.z, 60);
    wait(sim, 1);
    expect(near.has(f.id)).toBe(true);
    expect(near.size).toBeLessThan(24);
    hoverAt(sim, f.x + (f.x > 0 ? -1500 : 1500), f.z, 60);
    wait(sim, 1);
    expect(near.has(f.id)).toBe(false);
  });
});
