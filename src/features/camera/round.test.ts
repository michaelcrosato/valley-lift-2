import { describe, expect, it } from 'vitest';
import type { World } from '#kernel/index.ts';
import type { TreeSpot } from '#features/ground/api.ts';
import { hidden, Round } from './round.ts';

const tree = (x: number, z: number): TreeSpot => ({ x, y: 0, z, height: 20, crown: 6, trunk: 0.3 });
const land = (trees: TreeSpot[], top: (x: number, z: number) => number = () => 0) => ({
  top,
  trees: (x: number, z: number, reach: number) => trees.filter((t) => Math.hypot(t.x - x, t.z - z) < reach),
});
const p = { x: 0, y: 1, z: 0 };
const rest = { x: 0, y: 0, z: 0 };

describe('watching a wreck', () => {
  const watch = (ground: ReturnType<typeof land>, yaw = 0): number | undefined => {
    const round = new Round();
    const world = { use: () => ground } as unknown as World;
    let to: number | undefined;
    for (let i = 0; i < 60; i++) to ??= round.step(world, p, rest, yaw, 1 / 60);
    return to;
  };

  it('waits until it lies still', () => {
    const round = new Round();
    const world = { use: () => land([]) } as unknown as World;
    for (let i = 0; i < 300; i++)
      expect(round.step(world, p, { x: 4, y: 0, z: 0 }, 0, 1 / 60)).toBeUndefined();
  });

  it('stays where it is when it sees everything', () => {
    expect(watch(land([]), 1.3)).toBeCloseTo(1.3, 2);
  });

  it('goes round a tree, and no farther than it has to', () => {
    // Looking north from the south, a tree in between.
    const ground = land([tree(0.5, 7)]);
    expect(hidden(ground, p, 0, 15, 4)).toBeGreaterThan(0.9);
    const to = watch(ground)!;
    expect(hidden(ground, p, to, 15, 4)).toBeLessThan(0.1);
    expect(Math.abs(to)).toBeLessThan(1.6);
  });

  it('does not walk into a hillside', () => {
    // Steep ground to the south and the west.
    const ground = land([], (x, z) => Math.max(0, z * 0.8, -x * 0.8));
    const to = watch(ground)!;
    // South of the wreck means looking north. It has to stand north or east of it.
    expect(ground.top(-Math.sin(to) * 15, Math.cos(to) * 15)).toBeLessThan(4);
  });
});
