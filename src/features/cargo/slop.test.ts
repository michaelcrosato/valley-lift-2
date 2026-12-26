import { describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { TICK, vec3 } from '#kernel/index.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { Hold, weighHold, type Crate } from './api.ts';
import { above, slop, type Open, type Wave } from './slop.ts';

const pot: Open = { half: 0.15, deep: 0.2, rim: 0.03 };
const still = (): Wave => ({ x: 0, z: 0, vx: 0, vz: 0 });
/** Leaves a pot alone with the same push for some seconds, and tells how much is left in it. */
const stand = (w: Wave, felt: { x: number; y: number; z: number }, seconds: number, level = 1): number => {
  for (let t = 0; t < seconds; t += TICK) level -= slop(pot, w, level, vec3(felt.x, felt.y, felt.z), TICK);
  return level;
};

describe('soup in a pot', () => {
  it('lies level with the floor while the rotor pulls straight up through it, however far the machine leans', () => {
    for (const pull of [6, 9.81, 13]) {
      const w = still();
      expect(stand(w, { x: 0, y: pull, z: 0 }, 5)).toBe(1);
      expect(Math.hypot(w.x, w.z)).toBeLessThan(1e-9);
    }
  });

  it('leans back when it is pushed ahead, swings, and comes to rest at the angle of the push', () => {
    const w = still();
    // Forward is -z, so what is in the pot stands up behind.
    let most = 0;
    for (let t = 0; t < 12; t += TICK) {
      slop(pot, w, 1, vec3(0, 9.81, -1.2), TICK);
      most = Math.max(most, w.z);
    }
    expect(w.z).toBeCloseTo(1.2 / 9.81, 2);
    expect(w.x).toBeCloseTo(0, 6);
    // At first it goes nearly twice as far.
    expect(most).toBeGreaterThan(1.7 * w.z);
  });

  it('loses what stands above the rim, and then no more', () => {
    const w = still();
    const left = stand(w, { x: 4, y: 9.81, z: 0 }, 30);
    expect(left).toBeGreaterThan(0.6);
    expect(left).toBeLessThan(0.9);
    expect(above(pot, w, left)).toBeLessThan(0.004);
    expect(stand(w, { x: 4, y: 9.81, z: 0 }, 30, left)).toBeGreaterThan(left - 0.03);
    // Half empty, the same push does nothing.
    expect(stand(still(), { x: 4, y: 9.81, z: 0 }, 10, 0.5)).toBe(0.5);
  });

  const fly = async (
    plan: readonly (readonly [seconds: number, stick: Partial<Record<'pitch' | 'roll' | 'climb', number>>])[],
    height = 40,
  ): Promise<{ left: number; spilt: number; waves: number }> => {
    const sim = await startSim(only(await allFeatures(), 'player'));
    sim.advance(0.1);
    hoverAt(sim, -1000, 1600, height, 0, 0);
    const you = playerCraft(sim.world)!.entity;
    const soup: Crate = {
      ...{ id: 900, kind: 'soup', mass: 22, fragile: 0, condition: 1, to: 'larkspur', ready: true },
      at: { slot: 0 },
    };
    sim.world.need(you, Hold).crates.push(soup);
    weighHold(sim.world, you);
    let spilt = 0;
    let waves = 0;
    sim.listen((e) => {
      if (e.type !== 'cargo:spilt') return;
      spilt += e.data.lost;
      waves++;
      expect(e.data).toMatchObject({ craft: you, crate: 900 });
      expect(e.data.left).toBeCloseTo(1 - spilt, 5);
    });
    for (const [seconds, stick] of plan) {
      sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0, ...stick });
      sim.advance(seconds);
    }
    return { left: soup.condition, spilt, waves };
  };

  it('gets there nearly full with a pilot who is gentle with the stick', async () => {
    const { left, spilt } = await fly([
      [3, {}],
      [5, { pitch: 0.6 }],
      [2, { pitch: 0.6, roll: 0.15 }],
      [3, { pitch: 0.6 }],
      [12, {}],
    ]);
    expect(left).toBeGreaterThan(0.95);
    expect(left + spilt).toBeCloseTo(1, 5);
  });

  it('loses next to nothing on a soft landing, and a few spoons on a hasty one', async () => {
    const soft = await fly([[24, { climb: -0.15 }]], 3);
    expect(soft.left).toBeGreaterThan(0.97);
    const hasty = await fly([[24, { climb: -0.6 }]], 5);
    expect(hasty.left).toBeGreaterThan(0.8);
    expect(hasty.left).toBeLessThan(soft.left);
  });

  it('is all over the cabin when somebody throws the machine about', async () => {
    const { left, waves } = await fly([
      [2, { roll: 1 }],
      [2, { roll: -1 }],
      [1.5, { roll: 1 }],
      [1.5, { roll: -1 }],
      [6, {}],
    ]);
    expect(left).toBeLessThan(0.75);
    // It comes in waves, and each is told once.
    expect(waves).toBeGreaterThan(1);
    expect(waves).toBeLessThan(12);
  });
});
