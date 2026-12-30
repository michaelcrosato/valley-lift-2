import { expect, it, vi } from 'vitest';
import { startLab } from '../../../tests/support/lab.ts';
import { Physics } from './api.ts';

it('loads the engine once, however many games start at the same moment', async () => {
  const load = vi.spyOn(WebAssembly, 'instantiate');
  const labs = await Promise.all([startLab(), startLab(), startLab()]);
  expect(load).toHaveBeenCalledTimes(1);
  // And each of them has a world of its own to stand in.
  for (const lab of labs) {
    lab.fly(1);
    expect(lab.body.p.y).toBeGreaterThan(60);
  }
});

it('sees as far as the next house, and past trees, the ground and what flies', async () => {
  const lab = await startLab();
  const physics = lab.sim.world.use(Physics);
  const { ColliderDesc } = physics.rapier;
  const house = physics.addSolid('building', [ColliderDesc.cuboid(3, 3, 1).setTranslation(200, 503, 190)]);
  physics.addSolid('tree', [ColliderDesc.cuboid(3, 3, 1).setTranslation(200, 503, 180)]);
  lab.fly(0.1);
  const from = { x: 200, y: 503, z: 170 };
  expect(physics.sight(from, { x: 200, y: 503, z: 209 })).toBeCloseTo(19 / 39, 2);
  expect(physics.sight(from, { x: 200, y: 503, z: 188 })).toBe(1);
  expect(physics.sight(from, { x: 200, y: 509, z: 209 })).toBe(1);
  const { p } = lab.body;
  expect(physics.sight({ ...p, z: p.z + 12 }, { ...p, z: p.z - 12 })).toBe(1);
  house();
  lab.fly(0.1);
  expect(physics.sight(from, { x: 200, y: 503, z: 209 })).toBe(1);
});
