/** The camp in the rain. */
import { describe, expect, it } from 'vitest';
import { hoursAt } from '#features/clock/api.ts';
import { PLACES } from '#features/places/api.ts';
import { shelters } from '#features/showers/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { fire } from './fire.ts';

describe('the camp fire', () => {
  it('goes out in a shower, and burns again when the wood has dried', async () => {
    const sim = await startSim(await allFeatures());
    const { world } = sim;
    const { x, z } = world.define(PLACES, 'larkspur');
    sim.send('showers:none', { none: true });
    sim.advance(1);
    expect(fire(world)).toEqual({ burns: 1, rain: 0 });
    const from = hoursAt(world);
    sim.send('showers:add', { from, lasts: 0.8, x, z, vx: 0, vz: 0, wide: 700, hard: 0.9 });
    sim.advance(72);
    expect(fire(world).burns).toBe(0);
    expect(fire(world).rain).toBeGreaterThan(0.5);
    sim.send('clock:pass', { until: from + 2.6 });
    sim.advance(20);
    expect(fire(world)).toEqual({ burns: 1, rain: 0 });
  });

  it('is not under the awning, and the radio is', async () => {
    const { world } = await startSim(await allFeatures());
    const place = world.define(PLACES, 'larkspur');
    const roof = shelters(world).find((r) => Math.hypot(r.x - place.x, r.z - place.z) < 60)!;
    // Its front edge is above everybody's head, and it looks towards the pad.
    expect(roof.y).toBeGreaterThan(63);
    expect(
      Math.sin(roof.heading) * (place.x - roof.x) - Math.cos(roof.heading) * (place.z - roof.z),
    ).toBeGreaterThan(5);
  });
});
