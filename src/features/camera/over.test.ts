import { describe, expect, it } from 'vitest';
import type { Vec3 } from '#kernel/index.ts';
import { free, Over, type Sees } from './over.ts';

interface Box {
  /** Corners. */
  readonly a: readonly [number, number, number];
  readonly b: readonly [number, number, number];
}
/** Sees past everything but these boxes. */
const among =
  (...boxes: Box[]): Sees =>
  (from, to) => {
    let least = 1;
    for (const { a, b } of boxes) {
      let enters = 0;
      let leaves = 1;
      for (const [i, k] of (['x', 'y', 'z'] as const).entries()) {
        const way = to[k] - from[k];
        const [one, other] = [(a[i]! - from[k]) / way, (b[i]! - from[k]) / way];
        if (way === 0) {
          if (from[k] < a[i]! || from[k] > b[i]!) leaves = -1;
          continue;
        }
        enters = Math.max(enters, Math.min(one, other));
        leaves = Math.min(leaves, Math.max(one, other));
      }
      if (enters <= leaves) least = Math.min(least, enters);
    }
    return least;
  };

/** On the ground, looking north, and the eye south of it. */
const o = { x: 0, y: 1.6, z: 0 };
const TIP = 0.17;
const back = (tip: number, reach = 15): Vec3 => ({
  x: 0,
  y: 1.5 + Math.sin(tip) * reach,
  z: Math.cos(tip) * reach,
});
const barn: Box = { a: [-6, 0, 6], b: [6, 5, 11] };

const settle = (sees: Sees, over = new Over(), seconds = 4): Over => {
  for (let t = 0; t < seconds; t += 1 / 60) over.step(sees, o, TIP, back, 1 / 60, false);
  return over;
};

describe('looking over a house', () => {
  it('stays where it is in the open', () => {
    const over = settle(among());
    expect(over.rise).toBe(0);
    expect(over.reach).toBe(1);
  });

  it('rises until it sees the helicopter behind a barn, and no further than it has to', () => {
    const sees = among(barn);
    expect(free(sees, o, back(TIP))).toBeLessThan(0.5);
    const { rise, reach } = settle(sees);
    expect(free(sees, o, back(TIP + rise + 0.01))).toBe(1);
    expect(free(sees, o, back(TIP + rise - 0.2))).toBeLessThan(1);
    expect(reach).toBe(1);
  });

  it('does not mind a pole', () => {
    expect(settle(among({ a: [-0.1, 0, 7], b: [0.1, 9, 7.2] })).rise).toBe(0);
  });

  it('comes nearer under a roof, where there is nothing to look over', () => {
    const roof: Box = { a: [-9, 4, -9], b: [9, 4.4, 9] };
    const wall: Box = { a: [-9, 0, 8.6], b: [9, 4.4, 9] };
    const sees = among(roof, wall);
    const { rise, reach } = settle(sees);
    const eye = back(TIP + rise, 15 * reach);
    expect(eye.z).toBeLessThan(8.6);
    expect(eye.y).toBeLessThan(4);
    expect(eye.z).toBeGreaterThan(4);
  });

  it('is up quickly, waits, and comes down slowly', () => {
    const sees = among(barn);
    const high = settle(sees).rise;
    const over = settle(sees, new Over(), 0.6);
    expect(over.rise).toBeGreaterThan(high * 0.85);
    settle(among(), over, 0.4);
    expect(over.rise).toBeGreaterThan(high * 0.85);
    settle(among(), over, 1);
    expect(over.rise).toBeGreaterThan(high * 0.3);
    settle(among(), over, 6);
    expect(over.rise).toBeLessThan(0.01);
  });

  it('never moves in jumps while it goes by a row of houses', () => {
    const over = new Over();
    let last = 0;
    for (let i = 0; i < 60 * 8; i++) {
      const at = 40 - i / 12;
      const sees = among(
        ...[0, 9, 18, 27].map((z): Box => ({ a: [-4, 0, z + at - 20], b: [4, 6, z + at - 15] })),
      );
      over.step(sees, { ...o, y: 7 }, TIP, (t) => ({ ...back(t), y: back(t).y + 5.4 }), 1 / 60, false);
      expect(Math.abs(over.rise - last)).toBeLessThan(0.08);
      last = over.rise;
    }
  });

  it('is there at once when the game begins', () => {
    const over = new Over();
    over.step(among(barn), o, TIP, back, 1 / 60, true);
    expect(over.rise).toBeCloseTo(settle(among(barn)).rise, 1);
  });
});
