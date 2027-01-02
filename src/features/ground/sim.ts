import { defineSim, set3, type Entity, type World } from '#kernel/index.ts';
import { HEIGHT_CELL, WORLD_SIZE } from '#world/layout.ts';
import { plotAt, PLOUGHED, ROOTS, SPROUTING } from '#world/plots.ts';
import { waterLevel } from '#world/river.ts';
import { TREE_SHAPES, TREE_STRIDE, TREE_TILE, TREE_TILES, treesInTile } from '#world/scatter.ts';
import { toSite } from '#world/site.ts';
import {
  BARE,
  GRAVEL,
  loadTerrain,
  SCREE,
  SNOW_LINE,
  TREES,
  type GroundKind,
  type Terrain,
} from '#world/terrain.ts';
import { ROAD_HALF, RUT, WHEELS } from '#world/ways.ts';
import { Body, Physics, type BodyData } from '#features/physics/api.ts';
import {
  FLOORS,
  Ground,
  LAID,
  STANDING,
  type Floor,
  type GroundService,
  type Laid,
  type Standing,
  type TreeSpot,
} from './api.ts';

/** The ground is solid only near things that move, one square of this many metres at a time. */
const TILE = 256;
const TILE_CELLS = TILE / HEIGHT_CELL;
/** Fields that are mostly bare earth in autumn. */
const EARTH: readonly number[] = [PLOUGHED, SPROUTING, ROOTS];
/** Trees are solid this close to a moving thing. */
const TREE_REACH = 26;
/** Nothing that stands on the land is taller than this, so it is only solid for what flies lower. */
const TALLEST = 40;
/** Whoever has sunk into a floor by no more than this still stands on it. Metres. */
const SUNK = 0.9;

const covers = (f: Omit<Laid, 'of'>, x: number, z: number): boolean => {
  const own = toSite(f, x, z);
  return Math.abs(own.x) < f.wide / 2 && Math.abs(own.z) < f.long / 2;
};

/** The floor under a spot at this height, if there is one. */
export const floorUnder = (
  floors: readonly Floor[],
  x: number,
  z: number,
  from: number,
): Floor | undefined => {
  let best: Floor | undefined;
  for (const f of floors) {
    if (f.y > from + SUNK || (best && best.y > f.y)) continue;
    if (covers(f, x, z)) best = f;
  }
  return best;
};

const makeGround = (
  terrain: Terrain,
  floors: () => readonly Floor[],
  laid: () => readonly Laid[],
): GroundService => {
  const tiles = new Map<number, TreeSpot[]>();
  const treesAt = (tx: number, tz: number): TreeSpot[] => {
    const key = tz * TREE_TILES + tx;
    let list = tiles.get(key);
    if (!list) {
      list = [];
      if (tx >= 0 && tz >= 0 && tx < TREE_TILES && tz < TREE_TILES) {
        const t = treesInTile(terrain, tx, tz);
        for (let o = 0; o < t.length; o += TREE_STRIDE) {
          const shape = TREE_SHAPES[t[o + 5]!]!;
          const s = t[o + 3]!;
          // Bushes and saplings give way.
          if (shape.trunk * s < 0.06) continue;
          list.push({
            x: t[o]!,
            y: t[o + 1]!,
            z: t[o + 2]!,
            height: shape.height * s,
            crown: shape.crown * s,
            trunk: shape.trunk * s,
          });
        }
      }
      if (tiles.size > 400) tiles.clear();
      tiles.set(key, list);
    }
    return list;
  };
  const under = (x: number, z: number, from: number | undefined): Floor | undefined => {
    if (from === undefined) return undefined;
    const floor = floorUnder(floors(), x, z, from);
    // Where a bridge runs into a hill, it is the hill.
    return floor && terrain.height(x, z) < floor.y + 0.02 ? floor : undefined;
  };
  const height = (x: number, z: number, from?: number): number =>
    under(x, z, from)?.y ?? terrain.height(x, z);
  const water = (x: number, z: number, from?: number): number | undefined =>
    under(x, z, from) ? undefined : waterLevel(x, z, terrain.height(x, z));
  const kind = (x: number, z: number, from?: number): GroundKind => {
    const floor = under(x, z, from);
    if (floor) return floor.kind;
    if (water(x, z) !== undefined) return 'water';
    const slope = Math.hypot(height(x + 2, z) - height(x - 2, z), height(x, z + 2) - height(x, z - 2)) / 4;
    if (slope > 0.95) return 'rock';
    if (height(x, z) > SNOW_LINE) return 'snow';
    const way = terrain.way(x, z);
    if (way.road < ROAD_HALF || terrain.mask(GRAVEL, x, z) > 0.42 || terrain.mask(SCREE, x, z) > 0.5)
      return 'gravel';
    if (way.track < WHEELS + RUT || terrain.mask(BARE, x, z) > 0.4) return 'dirt';
    if (terrain.mask(TREES, x, z) > 0.35) return 'forest';
    return terrain.farmed(x, z) > 0.5 && EARTH.includes(plotAt(x, z).use) ? 'dirt' : 'grass';
  };
  return {
    terrain,
    floor: under,
    height,
    normal: (out, x, z, from) => (under(x, z, from) ? set3(out, 0, 1, 0) : terrain.normal(out, x, z)),
    water,
    top: (x, z, from) => water(x, z, from) ?? height(x, z, from),
    kind,
    tread: (x, z, from) =>
      (under(x, z, from) ? undefined : laid().find((l) => covers(l, x, z))?.of) ?? kind(x, z, from),
    trees(x, z, reach) {
      const out: TreeSpot[] = [];
      const at = (v: number): number => Math.floor((v + WORLD_SIZE / 2) / TREE_TILE);
      for (let tz = at(z - reach); tz <= at(z + reach); tz++)
        for (let tx = at(x - reach); tx <= at(x + reach); tx++)
          for (const t of treesAt(tx, tz)) if ((t.x - x) ** 2 + (t.z - z) ** 2 < reach * reach) out.push(t);
      return out;
    },
  };
};

const trunk = (t: TreeSpot): Standing => ({
  key: `tree ${t.x.toFixed(2)} ${t.z.toFixed(2)}`,
  kind: 'tree',
  shapes({ ColliderDesc }) {
    const half = t.height * 0.45;
    return [ColliderDesc.capsule(half, t.trunk).setTranslation(t.x, t.y + half, t.z)];
  },
});

/** The first of the four squares around a body, as one number. */
const squareOf = ({ p }: Readonly<BodyData>): number =>
  Math.floor((p.z + WORLD_SIZE / 2) / TILE - 0.5) * 1000 + Math.floor((p.x + WORLD_SIZE / 2) / TILE - 0.5);

/** Whatever is new, or was put somewhere else, needs ground under it before it falls. */
const arrive = (world: World): void => {
  const { over } = near.get(world)!;
  for (const [e, b] of world.query(Body))
    if (over.get(e) !== squareOf(b)) {
      solidify(world);
      return;
    }
};

/** Keeps a solid piece of ground, and whatever stands on it, around everything that moves. */
const solidify = (world: World): void => {
  const ground = world.use(Ground);
  const physics = world.use(Physics);
  const { rapier } = physics;
  const { solid, standing, over } = near.get(world)!;
  over.clear();
  const wantTiles = new Set<number>();
  const wantThings = new Set<string>();

  for (const [e, b] of world.query(Body)) {
    const square = squareOf(b);
    over.set(e, square);
    const j = Math.floor(square / 1000);
    const i = square - j * 1000;
    // The four squares around it, so there is always ground ahead.
    for (const [a, c] of [
      [i, j],
      [i + 1, j],
      [i, j + 1],
      [i + 1, j + 1],
    ] as const) {
      const key = c * 1000 + a;
      wantTiles.add(key);
      if (solid.has(key)) continue;
      const n = TILE_CELLS + 1;
      const h = new Float32Array(n * n);
      const x0 = a * TILE - WORLD_SIZE / 2;
      const z0 = c * TILE - WORLD_SIZE / 2;
      for (let u = 0; u < n; u++)
        for (let v = 0; v < n; v++) h[u * n + v] = ground.height(x0 + u * HEIGHT_CELL, z0 + v * HEIGHT_CELL);
      solid.set(
        key,
        physics.addSolid('ground', [
          rapier.ColliderDesc.heightfield(TILE_CELLS, TILE_CELLS, h, { x: TILE, y: 1, z: TILE })
            .setTranslation(x0 + TILE / 2, 0, z0 + TILE / 2)
            .setFriction(0.7),
        ]),
      );
    }
    if (b.p.y - ground.height(b.p.x, b.p.z) > TALLEST) continue;
    for (const around of world.content(STANDING).values())
      for (const t of around(world, b.p.x, b.p.z)) {
        wantThings.add(t.key);
        if (!standing.has(t.key)) standing.set(t.key, physics.addSolid(t.kind, t.shapes(rapier)));
      }
  }
  forget(solid, wantTiles);
  forget(standing, wantThings);
};

const forget = <K>(made: Map<K, () => void>, want: ReadonlySet<K>): void => {
  for (const [key, remove] of made)
    if (!want.has(key)) {
      remove();
      made.delete(key);
    }
};

interface Near {
  readonly solid: Map<number, () => void>;
  readonly standing: Map<string, () => void>;
  /** The square that each body was last seen in. */
  readonly over: Map<Entity, number>;
}
const near = new WeakMap<World, Near>();

export default defineSim({
  id: 'ground',
  requires: ['physics'],
  content: [STANDING.entry('trees', (world, x, z) => world.use(Ground).trees(x, z, TREE_REACH).map(trunk))],
  async setup(world, env) {
    let floors: readonly Floor[] | undefined;
    let laid: readonly Laid[] | undefined;
    const ground = makeGround(
      await loadTerrain(env.asset),
      () => (floors ??= [...world.content(FLOORS).values()].flat()),
      () => (laid ??= [...world.content(LAID).values()].flat()),
    );
    world.provide(Ground, ground);
    near.set(world, { solid: new Map(), standing: new Map(), over: new Map() });
  },
  start: solidify,
  resume: solidify,
  systems: [
    { id: 'ground.solidify', phase: 'sense', every: 0.2, run: solidify },
    { id: 'ground.arrive', phase: 'push', run: arrive },
  ],
});
