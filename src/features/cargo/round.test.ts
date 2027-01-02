import { describe, expect, it } from 'vitest';
import { findPerson, gapTo, walkTo } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { addCrate, depot } from './api.ts';

describe('what stands beside the cart', () => {
  it('is walked round, not through', async () => {
    const sim = await startSim(only(await allFeatures(), 'cargo', 'larkspur', 'dagny', 'player'));
    const { world } = sim;
    sim.advance(1);
    for (let i = 0; i < 6; i++)
      addCrate(world, 'larkspur', { kind: 'flour', mass: 100, fragile: 0, to: 'larkspur', ready: false });
    const piles = depot(world, 'larkspur').flatMap((c) => ('x' in c.at ? [c.at] : []));
    const place = world.define(PLACES, 'larkspur');
    const freight = place.freight!;
    // From behind the row to ahead of it.
    const [from, to] = [-4, 4].map((z) => standAt(place, { x: freight.x + 2, z: freight.z + z, turn: 0 }));
    const p = findPerson(world, 'dagny')!;
    Object.assign(p, { x: from!.x, z: from!.z, busy: 'test' });
    walkTo(world, p, to!);
    let gap = Infinity;
    for (let i = 0; i < 2000 && p.way.length > 0; i++) {
      sim.advance(1 / 120);
      for (const at of piles) gap = Math.min(gap, gapTo({ ...at, wide: 0.96, long: 0.8 }, p));
    }
    expect(p.way).toHaveLength(0);
    expect(Math.hypot(p.x - to!.x, p.z - to!.z)).toBeLessThan(0.3);
    expect(gap).toBeGreaterThan(0.15);
  });
});
