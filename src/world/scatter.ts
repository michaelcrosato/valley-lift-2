import { hash2, smoothstep } from '#kernel/index.ts';
import { ROAD, WORLD_SIZE } from './layout.ts';
import { LINE_CLEAR, underLine } from './line.ts';
import { samplePath } from './path.ts';
import {
  blockAt,
  blockBorder,
  blockEdge,
  fromPlots,
  laneAt,
  rowBorder,
  rowEdge,
  stripBorder,
  stripsIn,
  toPlots,
} from './plots.ts';
import { TREES, type Terrain } from './terrain.ts';

/**
 * Where every tree and bush stands. Worked out from the maps of the land the same way each time, so the picture and the
 * collision agree without storing half a million trees.
 */
export const TREE_TILE = 128;
export const TREE_TILES = WORLD_SIZE / TREE_TILE;

/** What grows here. The numbers match the order of the models in assets/trees/trees.py. */
export const SPRUCE = 0;
export const SPIRE = 1;
export const LARCH = 2;
export const BIRCH = 3;
export const POPLAR = 4;
export const SNAG = 5;
export const HAZEL = 6;
export const THORN = 7;

/** Metres at scale 1: height, how far the branches reach, and how thick the trunk is. Bushes have none, and give way. */
export const TREE_SHAPES = [
  { height: 20, crown: 3.3, trunk: 0.24 },
  { height: 21, crown: 2.3, trunk: 0.2 },
  { height: 18, crown: 3.2, trunk: 0.22 },
  { height: 14, crown: 3.1, trunk: 0.16 },
  { height: 22, crown: 2, trunk: 0.3 },
  { height: 10, crown: 0.9, trunk: 0.18 },
  { height: 3.2, crown: 1.8, trunk: 0 },
  { height: 2.3, crown: 1.5, trunk: 0 },
] as const;

/** Numbers per tree: x, y, z, scale, turn, kind, tint (0 to 1), spare. */
export const TREE_STRIDE = 8;

/** Metres between the places where a tree, or a bush of the undergrowth, may stand. */
const SPACING = 6.4;
const UNDERGROWTH = 5.12;
/** Metres between bushes in a hedge, and between poplars along the road. */
const HEDGE = 1.9;
const AVENUE = 11;
/** Bushes keep this far from the middle of a road and of a track. */
export const VERGE = { road: 6, track: 3 } as const;

/** Fills up with trees and then hands over a copy that is just long enough. */
class Grove {
  #numbers = new Float32Array(1200 * TREE_STRIDE);
  #n = 0;

  clear(): void {
    this.#n = 0;
  }

  add(t: Terrain, x: number, z: number, kind: number, scale: number, turn: number, tint: number): void {
    const steep =
      Math.hypot(t.height(x + 3, z) - t.height(x - 3, z), t.height(x, z + 3) - t.height(x, z - 3)) / 6;
    if (steep > 1.25) return;
    if (this.#n + TREE_STRIDE > this.#numbers.length) {
      const more = new Float32Array(this.#numbers.length * 2);
      more.set(this.#numbers);
      this.#numbers = more;
    }
    // Sunk a little, so no trunk hangs in the air on the downhill side.
    const sunk = (0.12 + steep * 0.35) * Math.min(1, TREE_SHAPES[kind]!.height / 10);
    this.#numbers.set([x, t.height(x, z) - sunk, z, scale, turn * Math.PI * 2, kind, tint, 0], this.#n);
    this.#n += TREE_STRIDE;
  }

  take(): Float32Array<ArrayBuffer> {
    return this.#numbers.slice(0, this.#n);
  }
}
const grove = new Grove();

const clear = (t: Terrain, x: number, z: number): boolean => {
  const { road, track } = t.way(x, z);
  return road > VERGE.road && track > VERGE.track;
};

const woods = (t: Terrain, tx: number, tz: number, x0: number, z0: number): void => {
  const side = TREE_TILE / SPACING;
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const gx = tx * side + i;
      const gz = tz * side + j;
      const x = x0 + (i + 0.12 + 0.76 * hash2(gx, gz, 501)) * SPACING;
      const z = z0 + (j + 0.12 + 0.76 * hash2(gx, gz, 502)) * SPACING;
      const d = t.mask(TREES, x, z);
      if (d < 0.04 || hash2(gx, gz, 503) > smoothstep(0, 0.8, d) * 0.9) continue;

      // Birch low down and at the edges, spruce in the thick of it, larch mixed in and higher up. Where it is cold and
      // crowded the spruces grow slim.
      const y = t.height(x, z);
      const luck = hash2(gx, gz, 505);
      const patch = hash2(Math.floor(x / 70), Math.floor(z / 70), 504) * 0.5 + luck * 0.5;
      const high = smoothstep(150, 480, y);
      const edge = 1 - smoothstep(0.25, 0.7, d);
      const birch = 0.1 + edge * 0.42 - high * 0.4;
      const larch = 0.14 + high * 0.3;
      const slim = 0.16 + high * 0.5 + (1 - edge) * 0.14;
      const kind =
        hash2(gx, gz, 509) < 0.014
          ? SNAG
          : patch < birch
            ? BIRCH
            : patch < birch + larch
              ? LARCH
              : hash2(Math.floor(x / 34), Math.floor(z / 34), 510) * 0.6 + luck * 0.4 < slim
                ? SPIRE
                : SPRUCE;

      const age = hash2(gx, gz, 506);
      // Trees at the edge are younger, and none grow tall near the snow.
      const scale =
        (0.5 + 0.72 * Math.sqrt(age)) *
        (0.66 + 0.42 * smoothstep(0.1, 0.8, d)) *
        (1 - 0.38 * smoothstep(380, 660, y));
      if (underLine(t, x, z) < LINE_CLEAR + TREE_SHAPES[kind].crown * scale * 0.7 || !clear(t, x, z))
        continue;
      grove.add(t, x, z, kind, scale, hash2(gx, gz, 507), hash2(gx, gz, 508));
    }
};

/** Bushes and saplings along the edge of the woods, and here and there on rough pasture. */
const undergrowth = (t: Terrain, tx: number, tz: number, x0: number, z0: number): void => {
  const side = TREE_TILE / UNDERGROWTH;
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const gx = tx * side + i;
      const gz = tz * side + j;
      const luck = hash2(gx, gz, 523);
      if (luck > 0.34) continue;
      const x = x0 + (i + hash2(gx, gz, 521)) * UNDERGROWTH;
      const z = z0 + (j + hash2(gx, gz, 522)) * UNDERGROWTH;
      const near = t.wooded(x, z);
      if (near < 0.02) continue;
      const d = t.mask(TREES, x, z);
      const fringe = smoothstep(0.02, 0.16, d) * (1 - smoothstep(0.4, 0.75, d));
      const field = t.farmed(x, z);
      const open =
        smoothstep(0.02, 0.1, near) * (1 - smoothstep(0.02, 0.1, d)) * (1 - smoothstep(0.1, 0.4, field));
      const clump = hash2(Math.floor(x / 23), Math.floor(z / 23), 524);
      if (luck > fringe * 0.34 + open * (clump > 0.72 ? 0.13 : 0.012) || !clear(t, x, z)) continue;
      const what = hash2(gx, gz, 525);
      const high = smoothstep(260, 520, t.height(x, z));
      const kind = what < 0.24 + high * 0.6 ? SPRUCE : what < 0.62 ? HAZEL : THORN;
      const size = hash2(gx, gz, 526);
      if (kind === SPRUCE && underLine(t, x, z) < LINE_CLEAR) continue;
      grove.add(
        t,
        x,
        z,
        kind,
        kind === SPRUCE ? 0.09 + 0.2 * size : 0.6 + 0.75 * size,
        hash2(gx, gz, 527),
        hash2(gx, gz, 528),
      );
    }
};

/** One stretch of hedge on the flat grid of the fields, from one corner to another. */
const hedge = (
  t: Terrain,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  id: number,
  inside: Inside,
): void => {
  const long = Math.hypot(u1 - u0, v1 - v0);
  const n = Math.floor(long / HEDGE);
  for (let k = 1; k < n; k++) {
    // Gaps where carts go through, and where it was cut for firewood.
    if (hash2(Math.floor(k / 6), id, 531) < 0.24 || hash2(k, id, 532) < 0.12) continue;
    const f = (k + hash2(k, id, 533) * 0.7) / n;
    const { x, z } = fromPlots(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f);
    if (!inside(x, z) || t.farmed(x, z) < 0.5 || t.mask(TREES, x, z) > 0.3 || !clear(t, x, z)) continue;
    const what = hash2(k, id, 534);
    const kind = what < 0.035 ? BIRCH : what < 0.42 ? HAZEL : THORN;
    const size = hash2(k, id, 535);
    const scale = kind === BIRCH ? 0.5 + 0.35 * size : 0.55 + 0.7 * size;
    if (kind === BIRCH && underLine(t, x, z) < LINE_CLEAR) continue;
    grove.add(t, x, z, kind, scale, hash2(k, id, 536), hash2(Math.floor(k / 9), id, 537) * 0.6 + size * 0.4);
  }
};
type Inside = (x: number, z: number) => boolean;

const hedges = (t: Terrain, x0: number, z0: number, inside: Inside): void => {
  let farmed = 0;
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (let j = 0; j <= 4; j++)
    for (let i = 0; i <= 4; i++) {
      const x = x0 + (i * TREE_TILE) / 4;
      const z = z0 + (j * TREE_TILE) / 4;
      farmed = Math.max(farmed, t.farmed(x, z));
      const p = toPlots(x, z);
      u0 = Math.min(u0, p.u - 4);
      u1 = Math.max(u1, p.u + 4);
      v0 = Math.min(v0, p.v - 4);
      v1 = Math.max(v1, p.v + 4);
    }
  if (farmed < 0.5) return;
  for (let r = blockAt(u0, v0).r; rowEdge(r) < v1; r++) {
    const top = rowEdge(r);
    const bottom = rowEdge(r + 1);
    for (let b = blockAt(u0, (top + bottom) / 2).b; blockEdge(b, r) < u1; b++) {
      const left = blockEdge(b, r);
      const right = blockEdge(b + 1, r);
      const id = b * 64 + r * 8192;
      if (rowBorder(b, r) === 'hedge') {
        // Beside the farm track, if there is one.
        const v = top + (laneAt((left + right) / 2, r) ? 3.1 : 0);
        hedge(t, left, v, right, v, id, inside);
      }
      if (blockBorder(b, r) === 'hedge') hedge(t, left, top, left, bottom, id + 1, inside);
      const { strips, turned } = stripsIn(b, r);
      for (let k = 1; k < strips; k++) {
        if (stripBorder(b, k, r) !== 'hedge') continue;
        const f = k / strips;
        if (turned)
          hedge(t, left + (right - left) * f, top, left + (right - left) * f, bottom, id + 1 + k, inside);
        else hedge(t, left, top + (bottom - top) * f, right, top + (bottom - top) * f, id + 1 + k, inside);
      }
    }
  }
};

/** Poplars stand in rows along stretches of the valley road, where it runs between fields. */
const avenue = samplePath(
  ROAD.points.map(([x = 0, z = 0]) => ({ x, z })),
  AVENUE,
);
const poplars = (t: Terrain, inside: Inside): void => {
  for (let i = 1; i < avenue.length - 1; i++) {
    const p = avenue[i]!;
    if (
      !inside(p.x, p.z) &&
      !inside(p.x + 9, p.z) &&
      !inside(p.x - 9, p.z) &&
      !inside(p.x, p.z + 9) &&
      !inside(p.x, p.z - 9)
    )
      continue;
    const stretch = Math.floor(p.s / 290);
    if (hash2(stretch, 0, 551) > 0.5) continue;
    const a = avenue[i - 1]!;
    const b = avenue[i + 1]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    for (const side of [-1, 1]) {
      if (hash2(i, side, 552) < 0.13 || (hash2(stretch, 1, 553) < 0.5 && side < 0)) continue;
      const x = p.x - ((b.z - a.z) / long) * side * 7.4;
      const z = p.z + ((b.x - a.x) / long) * side * 7.4;
      if (!inside(x, z) || t.farmed(x, z) < 0.35) continue;
      const size = hash2(i, side, 554);
      grove.add(t, x, z, POPLAR, 0.72 + 0.36 * size, hash2(i, side, 555), hash2(i, side, 556));
    }
  }
};

export const treesInTile = (t: Terrain, tx: number, tz: number): Float32Array<ArrayBuffer> => {
  const x0 = tx * TREE_TILE - WORLD_SIZE / 2;
  const z0 = tz * TREE_TILE - WORLD_SIZE / 2;
  const inside: Inside = (x, z) => x >= x0 && x < x0 + TREE_TILE && z >= z0 && z < z0 + TREE_TILE;
  grove.clear();
  woods(t, tx, tz, x0, z0);
  undergrowth(t, tx, tz, x0, z0);
  hedges(t, x0, z0, inside);
  poplars(t, inside);
  return grove.take();
};
