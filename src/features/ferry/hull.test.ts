import { beforeAll, describe, expect, it } from 'vitest';
import { rotate3, vec3, type Entity, type SimFeature, type Simulation } from '#kernel/index.ts';
import { nearestRiver } from '#world/river.ts';
import { hull, tug, upRiver } from '#app/debug/tug.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { Hanging, playerCraft } from '#features/flight/api.ts';
import { addLoad, Afloat, hookOn, type AfloatData } from '#features/hook/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { FERRY, HULL } from './hull.ts';
import { STONES } from './water.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
}, 60_000);

/** Another one like her, so that nobody minds what becomes of it. Its bow looks up the river. */
const put = (sim: Simulation, x: number, z: number, up = -0.1): Entity => {
  const { sample } = nearestRiver(x, z);
  const p = vec3(sample.x, sample.level + up, sample.z);
  return addLoad(sim.world, FERRY, p, Math.atan2(-sample.dx, sample.dz));
};
const body = (sim: Simulation, e: Entity): BodyData => sim.world.need(e, Body);
const wet = (sim: Simulation, e: Entity): AfloatData => sim.world.need(e, Afloat);
/** How much of her is up, as a share: 1 when she lies level. */
const upright = (b: BodyData): number => rotate3(vec3(), b.q, vec3(0, 1, 0)).y;

describe('a hull in the river', () => {
  it('floats where her weight says, level and dry', async () => {
    const sim = await startSim(features);
    const e = put(sim, 850, -700, 0.5);
    sim.advance(12);
    const b = body(sim, e);
    const deep = nearestRiver(b.p.x, b.p.z).sample.level - b.p.y;
    // Archimedes: 2050 kg over a bottom of 2.8 by 5.8 metres.
    expect(deep).toBeCloseTo(2050 / (1000 * HULL.wide * 5.8), 1);
    expect(upright(b)).toBeGreaterThan(0.999);
    expect(wet(sim, e).aboard).toBe(0);
  }, 30_000);

  it('goes where the river goes, and no faster', async () => {
    const sim = await startSim(features);
    const e = put(sim, 850, -700);
    sim.advance(15);
    const b = body(sim, e);
    const { sample } = nearestRiver(b.p.x, b.p.z);
    const along = b.v.x * sample.dx + b.v.z * sample.dz;
    expect(along).toBeGreaterThan(1.5);
    expect(along).toBeLessThan(3.2);
    expect(Math.abs(wet(sim, e).ahead)).toBeLessThan(0.5);
  }, 30_000);

  it('takes water over the bow only when she is pulled too fast', async () => {
    const towed = async (
      fast: number,
    ): Promise<{ aboard: number; ahead: number; pull: number; on: number }> => {
      const sim = await startSim(features);
      const e = put(sim, 850, -700);
      sim.advance(1);
      const b = body(sim, e);
      const at = upRiver(b.p.x, b.p.z, 10.5);
      hoverAt(sim, at.x, at.z, 8, Math.atan2(at.x - b.p.x, -(at.z - b.p.z)));
      const { entity } = playerCraft(sim.world)!;
      hookOn(sim.world, entity, e);
      const lifted: unknown[] = [];
      sim.listen((m) => {
        if (m.type === 'hook:lifted') lifted.push(m);
      });
      let lean = 0;
      for (let i = 0; i < 45 * 20; i++) {
        // A line lets go of a boat that is snatched away, so that one begins slowly.
        lean = tug(sim, { fast: Math.min(fast, 1 + i / 200), height: 9, out: 0 }, lean);
        sim.advance(0.05);
      }
      const { pull } = sim.world.need(entity, Hanging);
      expect(lifted, 'nobody lifts a boat').toEqual([]);
      const { aboard, ahead } = wet(sim, e);
      return { aboard, ahead, pull: Math.hypot(pull.x, pull.y, pull.z), on: hull(sim, e).fast };
    };
    const [easy, hasty] = await Promise.all([towed(2.5), towed(4.4)]);
    // Up the river, against all of it.
    expect(easy.on).toBeGreaterThan(1.8);
    expect(easy.ahead).toBeGreaterThan(4.2);
    expect(easy.pull).toBeGreaterThan(3500);
    expect(easy.pull).toBeLessThan(7500);
    expect(easy.aboard).toBeLessThan(5);
    expect(hasty.ahead).toBeGreaterThan(easy.ahead + 0.6);
    expect(hasty.aboard).toBeGreaterThan(200);
  }, 60_000);

  it('still swims when she is full, since she is made of wood', async () => {
    const sim = await startSim(features);
    const e = put(sim, 850, -700);
    sim.advance(1);
    wet(sim, e).aboard = 9000;
    sim.advance(20);
    const b = body(sim, e);
    const { level } = nearestRiver(b.p.x, b.p.z).sample;
    expect(level - b.p.y).toBeGreaterThan(0.25);
    expect(level - b.p.y).toBeLessThan(HULL.ramp);
    expect(upright(b)).toBeGreaterThan(0.95);
  }, 30_000);

  it('lies on the stones for as long as nobody pulls', async () => {
    const sim = await startSim(features);
    const b = body(sim, [...sim.world.query(Afloat)][0]![0]);
    sim.advance(60);
    expect(Math.hypot(b.p.x - STONES.x, b.p.z - STONES.z)).toBeLessThan(0.2);
    expect(Math.hypot(b.v.x, b.v.y, b.v.z)).toBeLessThan(0.05);
  }, 30_000);
});
