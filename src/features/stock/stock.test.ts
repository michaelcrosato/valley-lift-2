/** What is in a town's cellars. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Simulation, World } from '#kernel/index.ts';
import { addCrate, depot } from '#features/cargo/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { inStock, putBy, useUp } from './api.ts';

let sim: Simulation;
let world: World;
beforeEach(async () => {
  sim = await startSim(only(await allFeatures(), 'stock', 'player', 'sorrel'));
  ({ world } = sim);
});

describe('the stock of a town', () => {
  it('is what has arrived, less what was broken on the way', () => {
    const { entity: craft } = playerCraft(world)!;
    for (const condition of [1, 0.5]) {
      const crate = addCrate(world, 'sorrel', {
        kind: 'flour',
        mass: 330,
        fragile: 0.1,
        to: 'sorrel',
        ready: true,
      });
      depot(world, 'sorrel').at(-1)!.condition = condition;
      world.emit('cargo:unloaded', { craft, crate, place: 'sorrel', condition });
    }
    sim.advance(0.1);
    expect(inStock(world, 'sorrel', 'flour')).toBe(495);
    expect(inStock(world, 'sorrel', 'soup')).toBe(0);
    expect(inStock(world, 'larkspur', 'flour')).toBe(0);
  });

  it('gives what there is and no more, and says when that was the last of it', () => {
    const out: string[] = [];
    sim.listen((e) => e.type === 'stock:out' && out.push(e.data.kind));
    putBy(world, 'sorrel', 'oil', 100);
    expect(useUp(world, 'sorrel', 'oil', 70)).toBe(70);
    sim.advance(0.1);
    expect(out).toEqual([]);
    expect(useUp(world, 'sorrel', 'oil', 70)).toBe(30);
    expect(useUp(world, 'sorrel', 'oil', 70)).toBe(0);
    sim.advance(0.1);
    expect(out).toEqual(['oil']);
  });
});
