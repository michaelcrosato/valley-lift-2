import { clamp, lerp, set3, type Vec3 } from '#kernel/index.ts';
import { WORLD_SIZE } from './layout.ts';
import { unpackGrid } from './pack.ts';
import { ANY, ROADS, TRACKS, unpackWay, WAYS } from './ways.ts';

const HALF = WORLD_SIZE / 2;

/** What the ground is made of at a spot. Decides dust, sound and how soft a landing is. */
export type GroundKind = 'grass' | 'forest' | 'dirt' | 'gravel' | 'rock' | 'snow' | 'water';

/** The shape of the land and what covers it. The physics and the picture read the same numbers. */
export interface Terrain {
  /** Heights in metres, n by n, row by row from the north-west. Samples sit at cell centres. */
  readonly heights: Float32Array<ArrayBuffer>;
  readonly n: number;
  readonly cell: number;
  readonly low: number;
  readonly high: number;
  /** Four bytes per cell: trees, bare earth, gravel, loose stones. Half the resolution of the heights. */
  readonly masks: Uint8Array<ArrayBuffer>;
  /** Four bytes per cell: openness to the sky, dampness, farmland, how near the woods are. */
  readonly tint: Uint8Array<ArrayBuffer>;
  /** Four bytes per cell: how far off the nearest road and tracks are. See ways.ts. */
  readonly ways: Uint8Array<ArrayBuffer>;
  readonly m: number;
  height(x: number, z: number): number;
  /** Writes the direction the ground faces. */
  normal(out: Vec3, x: number, z: number): Vec3;
  /** Reads one of the four masks, 0 to 1. */
  mask(channel: 0 | 1 | 2 | 3, x: number, z: number): number;
  /** How much of the ground around here is split into fields, 0 to 1. Which field it is: see plots.ts. */
  farmed(x: number, z: number): number;
  /** How near the woods are, 0 to 1. 0 where people live. */
  wooded(x: number, z: number): number;
  /** Metres to the middle of the nearest gravel road and of the nearest track, if they are close. */
  way(x: number, z: number): { road: number; track: number };
}

export const TREES = 0;
export const BARE = 1;
export const GRAVEL = 2;
export const SCREE = 3;

/** Above this the ground is under snow, unless it is steep. */
export const SNOW_LINE = 760;

export const makeTerrain = (
  heights: Float32Array<ArrayBuffer>,
  n: number,
  masks: Uint8Array<ArrayBuffer>,
  tint: Uint8Array<ArrayBuffer>,
  ways: Uint8Array<ArrayBuffer>,
  m: number,
): Terrain => {
  const cell = WORLD_SIZE / n;
  const mcell = WORLD_SIZE / m;
  let low = Infinity;
  let high = -Infinity;
  for (const v of heights) {
    if (v < low) low = v;
    if (v > high) high = v;
  }

  const height = (x: number, z: number): number => {
    const u = clamp((x + HALF) / cell - 0.5, 0, n - 1.001);
    const v = clamp((z + HALF) / cell - 0.5, 0, n - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const o = j * n + i;
    return lerp(
      lerp(heights[o]!, heights[o + 1]!, fu),
      lerp(heights[o + n]!, heights[o + n + 1]!, fu),
      v - j,
    );
  };

  /** Reads between the cells of one of the smaller maps. They all have four channels. */
  const read = (map: Uint8Array, channel: number, x: number, z: number): number => {
    const u = clamp((x + HALF) / mcell - 0.5, 0, m - 1.001);
    const v = clamp((z + HALF) / mcell - 0.5, 0, m - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const o = (j * m + i) * WAYS + channel;
    const row = m * WAYS;
    return lerp(lerp(map[o]!, map[o + WAYS]!, fu), lerp(map[o + row]!, map[o + row + WAYS]!, fu), v - j);
  };

  return {
    heights,
    n,
    cell,
    low,
    high,
    masks,
    tint,
    ways,
    m,
    height,
    normal(out, x, z) {
      const dx = (height(x + cell, z) - height(x - cell, z)) / (2 * cell);
      const dz = (height(x, z + cell) - height(x, z - cell)) / (2 * cell);
      const k = 1 / Math.hypot(dx, 1, dz);
      return set3(out, -dx * k, k, -dz * k);
    },
    mask: (channel, x, z) => read(masks, channel, x, z) / 255,
    farmed: (x, z) => read(tint, 2, x, z) / 255,
    wooded: (x, z) => read(tint, 3, x, z) / 255,
    way(x, z) {
      if (read(ways, ANY, x, z) < 128) return { road: Infinity, track: Infinity };
      const off = (c: number): number => Math.abs(unpackWay(read(ways, c, x, z)));
      return { road: off(ROADS), track: Math.min(...TRACKS.map(off)) };
    },
  };
};

type Grid = Awaited<ReturnType<typeof unpackGrid>>;
const loaded = new WeakMap<object, Promise<Terrain>>();

/** Reads the valley. Asking again with the same loader gives the same one, so the picture and the physics share it. */
export const loadTerrain = (asset: (name: string) => Promise<ArrayBuffer>): Promise<Terrain> => {
  let t = loaded.get(asset);
  if (!t) loaded.set(asset, (t = readTerrain(asset)));
  return t;
};

const readTerrain = async (asset: (name: string) => Promise<ArrayBuffer>): Promise<Terrain> => {
  const [h, masks, tint, ways] = await Promise.all(
    ['height', 'masks', 'tint', 'ways'].map((name) => asset(`terrain/${name}.bin`).then(unpackGrid)),
  ).then((all) => all as [Grid, Grid, Grid, Grid]);
  const heights = new Float32Array(h.data.length);
  for (let i = 0; i < heights.length; i++) heights[i] = h.data[i]! * h.header.scale + h.header.offset;
  return makeTerrain(
    heights,
    h.header.n,
    masks.data as Uint8Array<ArrayBuffer>,
    tint.data as Uint8Array<ArrayBuffer>,
    ways.data as Uint8Array<ArrayBuffer>,
    masks.header.n,
  );
};
