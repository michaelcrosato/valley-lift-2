import { expect, it, vi } from 'vitest';
import { startLab } from '../../../tests/support/lab.ts';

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
