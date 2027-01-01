/** What a cow thinks of it, and what comes of that. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Entity, SimFeature, Simulation } from '#kernel/index.ts';
import { hoverAt, slingOn } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { loadOf } from '#features/hook/api.ts';
import { quiet } from '#features/jobs/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { cowOf, loadKind, Temper, type TemperData, type Who } from './api.ts';
import { COMMON } from './places.ts';
import { startle, temperOf } from './temper.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

interface Hung {
  readonly sim: Simulation;
  readonly load: Entity;
  readonly t: TemperData;
  readonly log: Happened[];
}
/** One of them on the line over the common, with her feet so many metres above it. */
const hung = async (who: Who, feet: number): Promise<Hung> => {
  const sim = await startSim(features);
  const { world } = sim;
  sim.advance(0.5);
  quiet(world, 1e6);
  hoverAt(sim, COMMON.x, COMMON.z, feet + 8);
  slingOn(sim, loadKind(who));
  const load = loadOf(world, playerCraft(world)!.entity)!.entity;
  const t = world.add(load, Temper, temperOf(cowOf(who), who));
  return { sim, load, t, log: follow(sim) };
};
const moods = (log: readonly Happened[]): unknown[] =>
  log.filter((e) => e.type === 'cows:mood').map(({ data }) => [data.mood, data.over]);

describe('the temper of a cow', () => {
  it('stays as it is under a machine that hangs still', async () => {
    const { sim, t, log } = await hung('feather', 20);
    sim.advance(45);
    expect(moods(log)).toEqual([]);
    expect(t.nerve).toBeLessThan(0.3);
    expect(t.milk).toBe(cowOf('feather').milk);
  }, 60_000);

  it('depends on how deep it is under Skylark, and on nobody else', async () => {
    const [deep, low, other] = await Promise.all([
      hung('skylark', 95),
      hung('skylark', 25),
      hung('duchess', 95),
    ]);
    for (const { sim } of [deep, low, other]) sim.advance(25);
    expect(moods(deep.log)).toContainEqual(['uneasy', 'high']);
    expect(moods(low.log)).toEqual([]);
    expect(moods(other.log)).toEqual([]);
  }, 90_000);

  it('makes Tuesday turn round and round as long as nothing happens', async () => {
    const { sim, log } = await hung('tuesday', 20);
    sim.advance(30);
    expect(moods(log)).toContainEqual(['uneasy', 'hangs']);
  }, 60_000);

  it('makes her kick, and each kick spills some milk, but she keeps her line and you your height', async () => {
    const { sim, load, t, log } = await hung('pardon', 30);
    sim.advance(6);
    const craft = playerCraft(sim.world)!;
    const { height } = craft.craft.read;
    startle(t);
    sim.advance(8);
    const kicks = log.filter((e) => e.type === 'cows:kick');
    expect(kicks.length).toBeGreaterThanOrEqual(7);
    expect(moods(log)).toContainEqual(['kicks', null]);
    expect(t.kicks).toBe(0);
    expect(t.milk).toBeLessThan(cowOf('pardon').milk - 1.5);
    expect(t.milk).toBeGreaterThanOrEqual(3);
    expect(loadOf(sim.world, craft.entity)?.entity).toBe(load);
    expect(craft.craft.wrecked).toBe(false);
    expect(Math.abs(craft.craft.read.height - height)).toBeLessThan(6);
  }, 60_000);
});
