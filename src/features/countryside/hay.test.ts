/** Hay gives way to a helicopter, in the real fields of the valley. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { FARM_KINDS, FARM_STRIDE } from '#world/farm.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { cover, Countryside, haycocks, Kept, Loose, nameOf, renew, SOFT, spoil } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** One in the middle of a field, with others around it. */
const pick = (sim: Simulation, what: 'haycock' | 'stook'): { i: number; x: number; z: number } => {
  const { things } = sim.world.use(Countryside).farm;
  const all: { i: number; x: number; z: number }[] = [];
  for (let o = 0; o < things.length; o += FARM_STRIDE)
    if (FARM_KINDS[things[o + 3]!] === what)
      all.push({ i: o / FARM_STRIDE, x: things[o]!, z: things[o + 2]! });
  const crowd = (t: { x: number; z: number }): number =>
    all.filter((q) => Math.hypot(q.x - t.x, q.z - t.z) < 30).length;
  return all.slice(0, 400).reduce((a, b) => (crowd(b) > crowd(a) ? b : a));
};
const still = (sim: Simulation, i: number): number => sim.world.use(Countryside).left[i]!;
const craft = (sim: Simulation): NonNullable<ReturnType<typeof playerCraft>>['craft'] =>
  playerCraft(sim.world)!.craft;
const flyFor = (sim: Simulation, seconds: number, pitch = 0): void => {
  sim.send('flight:stick', { pitch, roll: 0, yaw: 0, climb: 0 });
  for (let i = 0; i < seconds * 10; i++) sim.advance(0.1);
};

describe('hay under a helicopter', () => {
  it.each(['haycock', 'stook'] as const)('is stripped by a low hover within seconds: %s', async (what) => {
    const sim = await startSim(features);
    const { i, x, z } = pick(sim, what);
    hoverAt(sim, x + 3, z, 3.5);
    flyFor(sim, 1);
    expect(still(sim, i)).toBeLessThan(1);
    flyFor(sim, 7);
    expect(still(sim, i)).toBe(0);
    expect(craft(sim).condition).toBe(1);
    // It is the wind that does it, so what stands well away is left alone.
    const { left } = sim.world.use(Countryside);
    expect(left.filter((v) => v < 1).length).toBeLessThan(40);
    expect(said('dagny.hay')(sim.world)).toBe(true);
  });

  it('stands when you stay high, and when you pass quickly', async () => {
    const sim = await startSim(features);
    const { i, x, z } = pick(sim, 'haycock');
    hoverAt(sim, x, z, 24);
    flyFor(sim, 10);
    expect(still(sim, i)).toBe(1);

    hoverAt(sim, x, z + 40, 6);
    const b = sim.world.need(playerCraft(sim.world)!.entity, Body);
    b.v.z = -26;
    flyFor(sim, 3.5, 0.6);
    expect(b.p.z).toBeLessThan(z - 20);
    expect(still(sim, i)).toBeGreaterThan(0.9);
  });

  it('is knocked flat by the skids, which slows you but breaks nothing', async () => {
    const sim = await startSim(features);
    const { i, x, z } = pick(sim, 'haycock');
    hoverAt(sim, x, z + 6, 0.9);
    const b = sim.world.need(playerCraft(sim.world)!.entity, Body);
    b.v.z = -14;
    let before = 0;
    for (let k = 0; k < 40 && still(sim, i) > 0; k++) {
      before = b.v.z;
      sim.advance(1 / 60);
    }
    sim.advance(1 / 60);
    const after = b.v.z;
    expect(still(sim, i)).toBe(0);
    expect(after - before).toBeGreaterThan(0.2);
    expect(after - before).toBeLessThan(1.6);
    expect(craft(sim).wrecked).toBe(false);
    expect(craft(sim).condition).toBe(1);
  });

  it('is still gone when the game is loaded again', async () => {
    const sim = await startSim(features);
    const { i, x, z } = pick(sim, 'haycock');
    hoverAt(sim, x + 2, z, 3);
    flyFor(sim, 6);
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const again = await startSim(features, { save });
    expect(still(again, i)).toBe(0);
    expect([...again.world.use(Countryside).left].filter((v) => v < 1).length).toBe(
      Object.keys(again.world.state(Loose).left).length,
    );
  });

  it('knows how tall everything soft is', () => {
    for (const s of Object.values(SOFT)) expect(s.tall).toBeGreaterThan(s.wide);
  });
});

describe('a haycock with something over it', () => {
  const gone = (sim: Simulation): string[] => {
    const list: string[] = [];
    sim.listen((e) => {
      if (e.type === 'countryside:bared') list.push(e.data.what);
    });
    return list;
  };

  it('keeps its hat when you pass well clear, and loses it before any hay to a low hover', async () => {
    const sim = await startSim(features);
    const { i, x, z } = pick(sim, 'haycock');
    const { over } = sim.world.use(Countryside);
    const lost = gone(sim);
    cover(sim.world, i, 'hat');
    // Hay without a hat would feel this.
    hoverAt(sim, x + 18.5, z, 4);
    flyFor(sim, 5);
    expect(over[i]).toBe(1);
    expect(still(sim, i)).toBe(1);

    hoverAt(sim, x + 7, z, 4);
    for (let t = 0; t < 40 && over[i] === 1; t++) sim.advance(0.1);
    expect(over[i]).toBe(0);
    expect(lost).toEqual(['hat']);
    // The hat went in one piece, and the hay under it has hardly begun to.
    expect(still(sim, i)).toBeGreaterThan(0.9);
    flyFor(sim, 8);
    expect(still(sim, i)).toBe(0);
  });

  it('is the same in a game that is loaded: hats, wet hay, and what was put up again', async () => {
    const sim = await startSim(features);
    const { x, z } = pick(sim, 'haycock');
    const [a, b, c] = haycocks(sim.world, x, z, 40).map((h) => h.i);
    cover(sim.world, a!, 'sheet');
    spoil(sim.world, b!);
    cover(sim.world, c!, 'hat');
    spoil(sim.world, c!);
    renew(sim.world, c!);
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const { world } = await startSim(features, { save });
    const now = world.use(Countryside);
    expect([a, b, c].map((i) => now.over[i!])).toEqual([2, 0, 0]);
    expect([a, b, c].map((i) => now.spoilt[i!])).toEqual([0, 1, 0]);
    expect(world.state(Kept).over).toEqual({ [nameOf(now.farm.things, a! * FARM_STRIDE)]: 'sheet' });
  });
});
