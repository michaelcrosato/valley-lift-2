import { clamp, type Rng, type World } from '#kernel/index.ts';
import '#features/countryside/api.ts';
import { footing, Ground, type TreeSpot } from '#features/ground/api.ts';
import { overhead, PLACES, type Place } from '#features/places/api.ts';
import type { Nook } from './api.ts';

/** Metres of open grass that a helicopter needs, from the middle to the nearest trunk, and how steep it may be there. */
const ROOM = 15;
const STEEP = 0.13;
/** How far the tree she stands by is from there. */
const EDGE = [17, 42] as const;
/** So many trees around hers make a wood, within so many metres. */
const WOOD = { trees: 9, within: 42 } as const;
/** Nobody gets lost in sight of somebody else's house. */
const LONELY = 330;
const TRIES = 2400;

interface Spot {
  readonly x: number;
  readonly z: number;
}
const gap = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);
const RING = Array.from(
  { length: 8 },
  (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)] as const,
);

/** One walks there from the town without getting one's feet wet. */
const dryShod = (world: World, from: Spot, to: Spot): boolean => {
  const ground = world.use(Ground);
  const steps = Math.ceil(gap(from, to) / 9);
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (ground.water(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k) !== undefined) return false;
  }
  return true;
};

/** A meadow with nothing in it, big enough and level enough to come down on. */
const open = (world: World, at: Spot): boolean => {
  const ground = world.use(Ground);
  const middle = ground.height(at.x, at.z);
  for (const r of [5, 10])
    for (const [s, c] of RING) {
      const [x, z] = [at.x + s * r, at.z + c * r];
      if (ground.water(x, z) !== undefined || Math.abs(ground.height(x, z) - middle) > r * STEEP)
        return false;
    }
  const kind = ground.kind(at.x, at.z);
  return (
    (kind === 'grass' || kind === 'forest') &&
    ground.trees(at.x, at.z, ROOM).length === 0 &&
    overhead(world, at.x, at.z, 30).length === 0 &&
    RING.every(([s, c]) => {
      const [x, z] = [at.x + s * 6, at.z + c * 6];
      return footing(world, { x, y: ground.height(x, z), z }, 1);
    })
  );
};

/** An old tree at the edge of that meadow with a wood behind it, and where one stands beside it, with the grass before one. */
const shelter = (world: World, field: Spot): { tree: TreeSpot; stands: Nook['stands'] } | undefined => {
  const ground = world.use(Ground);
  const near = ground
    .trees(field.x, field.z, EDGE[1])
    .filter((t) => gap(t, field) > EDGE[0])
    .sort((a, b) => b.trunk - a.trunk);
  for (const tree of near.slice(0, 6)) {
    if (ground.trees(tree.x, tree.z, WOOD.within).length < WOOD.trees) continue;
    const far = gap(tree, field);
    const [x, z] = [(field.x - tree.x) / far, (field.z - tree.z) / far];
    const off = tree.trunk + 0.62;
    const at = { x: tree.x + x * off, z: tree.z + z * off };
    if (!footing(world, { ...at, y: ground.height(at.x, at.z) }, 0.35)) continue;
    return { tree, stands: { ...at, heading: Math.atan2(tree.x - at.x, at.z - tree.z) } };
  }
  return undefined;
};

/** Where she is today, so many metres from the town: a tree at the edge of a wood, with a meadow beside it. */
export const nookFor = (
  world: World,
  rng: Rng,
  town: Place,
  [least, most]: readonly [number, number],
): Nook | undefined => {
  const others = [...world.content(PLACES).values()].filter((p) => p !== town);
  for (let i = 0; i < TRIES; i++) {
    const way = rng.range(0, 2 * Math.PI);
    const far = rng.range(least, most);
    const field = { x: town.x + Math.sin(way) * far, z: town.z - Math.cos(way) * far };
    if (others.some((p) => gap(p, field) < LONELY) || !open(world, field)) continue;
    const found = shelter(world, field);
    if (!found || !dryShod(world, town, found.stands)) continue;
    const { tree, stands } = found;
    return { tree: { x: tree.x, z: tree.z, trunk: clamp(tree.trunk, 0.1, 1) }, stands, field };
  }
  return undefined;
};
