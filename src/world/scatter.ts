import { hash2, smoothstep } from '#kernel/index.ts';
import { CROSSING, WORLD_SIZE } from './layout.ts';
import { TREES, type Terrain } from './terrain.ts';

/**
 * Where every tree stands. Worked out from the forest mask the same way each time, so the picture and the collision
 * agree without storing half a million trees.
 */
export const TREE_TILE = 128;
export const TREE_TILES = WORLD_SIZE / TREE_TILE;

/** Kinds of tree. The numbers match the order of the models. */
export const SPRUCE = 0;
export const LARCH = 1;
export const BIRCH = 2;
export const SNAG = 3;

/** Height in metres of each kind at scale 1, and the radius of its crown. */
export const TREE_SHAPES = [
  { height: 19, crown: 3.1, trunk: 0.24 },
  { height: 17, crown: 3.3, trunk: 0.22 },
  { height: 13, crown: 3.4, trunk: 0.16 },
  { height: 10, crown: 0.9, trunk: 0.18 },
] as const;

/** Numbers per tree: x, y, z, scale, turn, kind, tint (0 to 1), spare. */
export const TREE_STRIDE = 8;

const SPACING = 6.4;
const PER_SIDE = TREE_TILE / SPACING;

const cos = Math.cos(CROSSING.heading);
const sin = Math.sin(CROSSING.heading);
const onCrossing = (x: number, z: number): boolean => {
  const dx = x - CROSSING.x;
  const dz = z - CROSSING.z;
  return Math.abs(dx * cos + dz * sin) < CROSSING.clear && Math.abs(dz * cos - dx * sin) < CROSSING.half;
};

export const treesInTile = (t: Terrain, tx: number, tz: number): Float32Array<ArrayBuffer> => {
  const x0 = tx * TREE_TILE - WORLD_SIZE / 2;
  const z0 = tz * TREE_TILE - WORLD_SIZE / 2;
  const out = new Float32Array(PER_SIDE * PER_SIDE * TREE_STRIDE);
  let n = 0;
  for (let j = 0; j < PER_SIDE; j++) {
    for (let i = 0; i < PER_SIDE; i++) {
      const gx = tx * PER_SIDE + i;
      const gz = tz * PER_SIDE + j;
      const x = x0 + (i + 0.12 + 0.76 * hash2(gx, gz, 501)) * SPACING;
      const z = z0 + (j + 0.12 + 0.76 * hash2(gx, gz, 502)) * SPACING;
      const d = t.mask(TREES, x, z);
      if (d < 0.04 || hash2(gx, gz, 503) > smoothstep(0, 0.8, d) * 0.9) continue;
      if (onCrossing(x, z)) continue;
      const y = t.height(x, z);
      const steep =
        Math.hypot(t.height(x + 3, z) - t.height(x - 3, z), t.height(x, z + 3) - t.height(x, z - 3)) / 6;
      if (steep > 1.25) continue;

      // Birch low down and at the edges, spruce in the thick of it, larch mixed in and higher up.
      const patch = hash2(Math.floor(x / 70), Math.floor(z / 70), 504) * 0.5 + hash2(gx, gz, 505) * 0.5;
      const high = smoothstep(150, 480, y);
      const edge = 1 - smoothstep(0.25, 0.7, d);
      const birch = 0.1 + edge * 0.42 - high * 0.4;
      const larch = 0.14 + high * 0.3;
      const kind = patch < birch ? BIRCH : patch < birch + larch ? LARCH : SPRUCE;

      const age = hash2(gx, gz, 506);
      const scale =
        (0.5 + 0.72 * Math.sqrt(age)) *
        (0.82 + 0.26 * smoothstep(0.1, 0.8, d)) *
        (1 - 0.38 * smoothstep(380, 660, y));
      const o = n * TREE_STRIDE;
      out[o] = x;
      out[o + 1] = y - 0.12 - steep * 0.35;
      out[o + 2] = z;
      out[o + 3] = scale;
      out[o + 4] = hash2(gx, gz, 507) * Math.PI * 2;
      out[o + 5] = kind;
      out[o + 6] = hash2(gx, gz, 508);
      n++;
    }
  }
  return out.slice(0, n * TREE_STRIDE);
};
