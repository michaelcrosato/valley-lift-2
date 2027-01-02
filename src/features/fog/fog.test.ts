/** Fog in the real valley: when it lies there, how one gets out of it, and what a rotor does to it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { HOUR } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { mayRest, nextRest, resting } from '#features/rest/api.ts';
import { showersOn } from '#features/showers/api.ts';
import { sightAt } from '#features/weather/api.ts';
import { vec3, type SimFeature, type World } from '#kernel/index.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { blind, Fog, fogAt, fogDepth, fogOn, fogTop, foggy } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

type Spot = readonly [number, number];
const CAMP: Spot = [-880, 1080];
const SORREL: Spot = [1120, -930];
const over = (world: World, [x, z]: Spot, up: number): ReturnType<typeof vec3> =>
  vec3(x, world.use(Ground).height(x, z) + up, z);

describe('fog', () => {
  it('is there when one wakes up on the second day, and gone by half past nine', async () => {
    const { world } = await startSim(features);
    expect(foggy(world)).toBe(false);
    for (const h of [8.7, 12, 18, 23]) expect(fogDepth(h, world.seed)).toBe(0);
    const s = world.state(Fog);
    s.deep = fogDepth(24 + 6.2, world.seed);
    for (const place of [CAMP, SORREL]) {
      // On the pad one sees the length of a football field, and it goes higher than the roofs.
      expect(sightAt(world, over(world, place, 2))).toBeLessThan(150);
      expect(fogTop(world, ...place)! - over(world, place, 0).y).toBeGreaterThan(20);
      // One climbs out of it into a clear morning.
      expect(sightAt(world, over(world, place, 70))).toBeGreaterThan(10_000);
    }
    expect(fogDepth(24 + 9.5, world.seed)).toBe(0);
  });

  it('mostly follows a wet evening', () => {
    const mornings = Array.from({ length: 300 }, (_, i) => {
      const day = i + 3;
      const wet = showersOn(day - 1, 5).some((s) => s.from + s.lasts > (day - 1) * 24 - 8);
      return { wet, fog: fogOn(day, 5) > 0 };
    });
    const share = (list: typeof mornings): number => list.filter((m) => m.fog).length / list.length;
    expect(share(mornings)).toBeGreaterThan(0.25);
    expect(share(mornings)).toBeLessThan(0.5);
    expect(share(mornings.filter((m) => m.wet))).toBeGreaterThan(3 * share(mornings.filter((m) => !m.wet)));
  });

  it('thins as the morning goes on, and never grows again', () => {
    let was = Infinity;
    for (let h = 6; h < 9.5; h += 1 / HOUR) {
      const deep = fogDepth(24 + h, 1);
      expect(deep).toBeLessThanOrEqual(was);
      expect(was - deep < 0.5 || was === Infinity).toBe(true);
      was = deep;
    }
  });

  it('is worth waiting for at the camp until it has lifted', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    storySoFar(sim, 6.2);
    sim.advance(14);
    expect([blind(world, 'larkspur'), mayRest(world), nextRest(world).until]).toEqual([true, true, 'fog']);
    const said: string[] = [];
    sim.listen((e) => {
      if (e.type === 'radio:say') said.push(e.data.line);
    });
    sim.send('rest:begin', {});
    sim.advance(12);
    expect(resting(world)).toBe(false);
    expect(blind(world, 'larkspur')).toBe(false);
    // The river still lies under it, for whoever gets up to look.
    expect(world.state(Fog).deep).toBeGreaterThan(3);
    expect(said.filter((id) => id.startsWith('fog.gone.'))).toHaveLength(1);
    expect(nextRest(world).until).toBe('evening');
  });

  it('opens under a rotor that stands over it, and closes when that is gone', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    sim.send('fog:hold', { deep: 40 });
    sim.advance(0.5);
    const spot = [-980, 1600] as const;
    const thick = fogTop(world, ...spot)! - world.use(Ground).height(...spot);
    expect(thick).toBeGreaterThan(15);
    hoverAt(sim, ...spot, thick + 9, 0.9, 0);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
    const down = (): number => {
      const { p } = world.need(playerCraft(world)!.entity, Body);
      return fogAt(world, vec3(p.x, world.use(Ground).height(p.x, p.z) + 4, p.z));
    };
    sim.advance(1);
    expect(down()).toBeGreaterThan(0.9);
    let took = 0;
    for (; down() > 0.05 && took < 60; took += 0.5) sim.advance(0.5);
    // Long enough to be work, and short enough that nobody gives up.
    expect(took).toBeGreaterThan(6);
    expect(took).toBeLessThan(30);
    // Forty metres to the side nothing has changed.
    expect(fogAt(world, over(world, [spot[0] + 70, spot[1]], 4))).toBeGreaterThan(0.9);
    hoverAt(sim, -400, 1900, 200, 0.9, 30);
    sim.advance(90);
    expect(world.state(Fog).holes).toHaveLength(0);
  }, 60_000);
});
