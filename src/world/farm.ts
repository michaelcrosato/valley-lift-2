import { clamp, hash2, smoothstep } from '#kernel/index.ts';
import { war } from './front.ts';
import { ROAD, WORLD_SIZE } from './layout.ts';
import { samplePath } from './path.ts';
import {
  blockAt,
  blockBorder,
  blockEdge,
  fromPlots,
  HAY,
  laneAt,
  PASTURE,
  plotAt,
  ROOTS,
  rowBorder,
  rowEdge,
  SPROUTING,
  stripBorder,
  stripsIn,
  STUBBLE,
} from './plots.ts';
import { waterLevel } from './river.ts';
import { TREE_STRIDE, TREE_TILE, treesInTile, VERGE } from './scatter.ts';
import { fromSite, toSite, type Site } from './site.ts';
import { SCREE, TREES, type Terrain } from './terrain.ts';

/**
 * What people have put on their land: walls and fences along the borders, barns, hay hung up to dry, sheaves, heaps of
 * stones. Like the trees it follows from where the fields are, so the picture, the collisions and the tests agree.
 *
 * The names are those of the models in assets/places/countryside.py, in the same order.
 */
export const FARM_KINDS = [
  'wall',
  'wall-fallen',
  'fence',
  'fence-fallen',
  'gate',
  'barn',
  'shelter',
  'ruin',
  'haycock',
  'stook',
  'boulder',
  'slab',
  'cairn',
  'trough',
  'wagon',
  'scarecrow',
  'trunks',
  'wagon-lame',
] as const;
export type FarmKind = (typeof FARM_KINDS)[number];

/**
 * Numbers per thing: x, y, z, kind, turn, scale, slope, luck. It is turned about the vertical like everything in three.js.
 * `slope` is how many metres it climbs for each metre along its own x. Things along a border have their scale only in
 * that direction, so that they meet end to end. `luck` is a number of its own from 0 to 1.
 */
export const FARM_STRIDE = 8;
const TILE = 128;
const TILES = WORLD_SIZE / TILE;

export interface Farm {
  readonly things: Float32Array;
  /** Where the things of each square of the map start in the list, square by square. One more than there are squares. */
  readonly starts: Uint32Array;
}

/** Metres of wall or fence in one piece. */
const PIECE = 3;
/** The rows of hay and of stubble that src/view/glsl/ground.ts draws, in metres. */
const SWATH = 7.6;
const DRILL = 4.6;
/** Carts turn at the ends of a field, so nothing stands there. */
const TURNING = 9;
/** Farm tracks between fields need this much room to either side. */
const LANE_SIDE = 3.1;

class Yard {
  #numbers = new Float32Array(16384 * FARM_STRIDE);
  #n = 0;

  put(
    x: number,
    y: number,
    z: number,
    kind: FarmKind,
    turn: number,
    scale: number,
    luck: number,
    slope = 0,
  ): void {
    if (this.#n + FARM_STRIDE > this.#numbers.length) {
      const more = new Float32Array(this.#numbers.length * 2);
      more.set(this.#numbers);
      this.#numbers = more;
    }
    this.#numbers.set([x, y, z, FARM_KINDS.indexOf(kind), turn, scale, slope, luck], this.#n);
    this.#n += FARM_STRIDE;
  }

  /** Sorts everything into the squares of the map. */
  finish(): Farm {
    const n = this.#n / FARM_STRIDE;
    const starts = new Uint32Array(TILES * TILES + 1);
    const tile = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const at = (v: number): number => clamp(Math.floor((v + WORLD_SIZE / 2) / TILE), 0, TILES - 1);
      const k = at(this.#numbers[i * FARM_STRIDE + 2]!) * TILES + at(this.#numbers[i * FARM_STRIDE]!);
      tile[i] = k;
      starts[k + 1]!++;
    }
    for (let k = 0; k < TILES * TILES; k++) starts[k + 1]! += starts[k]!;
    const next = starts.slice();
    const things = new Float32Array(this.#n);
    for (let i = 0; i < n; i++)
      things.set(
        this.#numbers.subarray(i * FARM_STRIDE, (i + 1) * FARM_STRIDE),
        next[tile[i]!]!++ * FARM_STRIDE,
      );
    return { things, starts };
  }
}

/** Up on the terraces the fields are full of stones, so that is what people build with. Down by the river it is wood. */
const stony = (y: number): number => smoothstep(64, 88, y);

/** Whether a spot is inside a line of corners that comes back to where it began. */
const within = (corners: readonly (readonly number[])[], x: number, z: number): boolean => {
  let inside = false;
  let last = corners.at(-1)!;
  for (const c of corners) {
    const [ax = 0, az = 0] = last;
    const [bx = 0, bz = 0] = c;
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside;
    last = c;
  }
  return inside;
};

/** Turns something so that its front, -z, looks this way. */
const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** A spot on the map. */
interface Spot {
  readonly x: number;
  readonly z: number;
}

const lay = (t: Terrain, sites: readonly Site[]): Farm => {
  const yard = new Yard();
  const tilt = (x: number, z: number, d: number): number =>
    Math.hypot(t.height(x + d, z) - t.height(x - d, z), t.height(x, z + d) - t.height(x, z - d)) / (2 * d);
  const free = (x: number, z: number, more = 0): boolean => {
    const { road, track } = t.way(x, z);
    return road > VERGE.road + more && track > VERGE.track + more && t.mask(TREES, x, z) < 0.3;
  };
  /** Somebody has been here with a wagon. */
  const cleared = (x: number, z: number): boolean =>
    sites.some((s) => {
      const own = toSite(s, x, z);
      return s.cleared !== undefined && within(s.cleared, own.x, own.z);
    });

  /**
   * Pieces of a wall or a fence, end to end. `at` says where the line runs, from 0 to 1 along it, and `what` decides
   * what each piece is, or that there is none.
   */
  const pieces = (
    n: number,
    id: number,
    at: (along: number) => Spot,
    what: (k: number, x: number, z: number) => FarmKind | undefined,
  ): void => {
    let a = at(0);
    let ay = t.height(a.x, a.z);
    for (let k = 0; k < n; k++) {
      const b = at((k + 1) / n);
      const by = t.height(b.x, b.z);
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const long = Math.hypot(dx, dz);
      const slope = (by - ay) / long;
      const kind = Math.abs(slope) < 0.8 ? what(k, x, z) : undefined;
      if (kind)
        yard.put(
          x,
          (ay + by) / 2,
          z,
          kind,
          Math.atan2(-dz, dx),
          long / PIECE,
          hash2(k, id, 564),
          kind === 'gate' ? 0 : slope,
        );
      a = b;
      ay = by;
    }
  };

  /** A wall or a fence from one corner on the flat grid of the fields to another. */
  const border = (u0: number, v0: number, u1: number, v1: number, id: number): void => {
    const n = Math.round(Math.hypot(u1 - u0, v1 - v0) / PIECE);
    if (n < 6) return;
    const middle = fromPlots((u0 + u1) / 2, (v0 + v1) / 2);
    const wall = hash2(id, 0, 561) < 0.08 + 0.84 * stony(t.height(middle.x, middle.z));
    const gate = 2 + Math.floor(hash2(id, 1, 561) * (n - 4));
    const shut = hash2(id, 2, 561) < 0.7;
    pieces(
      n,
      id,
      (f) => fromPlots(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f),
      (k, x, z) => {
        const near = war(x, z);
        // Stones get fetched for other walls, and rails for firewood.
        const gone = hash2(Math.floor(k / 7), id, 563) < (wall ? 0.06 : 0.1) + near * (wall ? 0.12 : 0.4);
        if (gone || (k === gate && !shut) || t.farmed(x, z) <= 0.5 || !free(x, z)) return undefined;
        if (k === gate) return 'gate';
        const down = hash2(k, id, 562) < 0.045 + near * 0.3;
        return wall ? (down ? 'wall-fallen' : 'wall') : down ? 'fence-fallen' : 'fence';
      },
    );
  };

  /** Somewhere on a strip of land: metres along it and across it. */
  type Strip = (along: number, across: number) => Spot;

  const field = (at: Strip, id: number, r: number): void => {
    const c = at(0.5, 0.5);
    const plot = plotAt(c.x, c.z);
    const { long, wide, use } = plot;
    const luck = (what: number): number => hash2(id, r, what);
    const on: Strip = (along, across) => at(along / long, across / wide);
    const good = (x: number, z: number): boolean =>
      t.farmed(x, z) > 0.6 && free(x, z, 2) && tilt(x, z, 3) < 0.4;
    /** The way the strip runs. */
    const run = (along: number, across: number): { dx: number; dz: number } => {
      const p = on(along, across);
      const q = on(along + 1, across);
      return { dx: q.x - p.x, dz: q.z - p.z };
    };

    const hay = use === HAY && luck(571) < 0.52;
    if (hay || (use === STUBBLE && luck(571) < 0.42)) {
      // They start at one end, and not everybody has finished.
      const done = Math.min(1, 0.4 + 0.9 * luck(572));
      const back = luck(573) < 0.5;
      const row = hay ? SWATH : DRILL * 2;
      const step = hay ? 8.4 : 6.6;
      const edge = hay ? 3 : 3.4;
      for (let i = 1; i * row < wide - edge; i++)
        for (let k = 0; ; k++) {
          const h = i * 512 + k;
          const along = TURNING + (k + 0.5 + 0.5 * (hash2(h, id, 574 + r) - 0.5)) * step;
          if (along > long - TURNING || along > TURNING + (long - 2 * TURNING) * done) break;
          if (i * row < edge || hash2(h, id, 1574 + r) < 0.05) continue;
          const p = on(back ? long - along : along, i * row + (hash2(h, id, 2574 + r) - 0.5) * 1.3);
          if (!good(p.x, p.z) || cleared(p.x, p.z)) continue;
          const own = hash2(h, id, 3574 + r);
          yard.put(
            p.x,
            t.height(p.x, p.z) - 0.04,
            p.z,
            hay ? 'haycock' : 'stook',
            own * Math.PI * 14,
            0.84 + 0.3 * hash2(h, id, 4574 + r),
            own,
          );
        }
      if (luck(575) < 0.45) {
        // The cart is where the work stopped.
        const along = clamp(TURNING + (long - 2 * TURNING) * done + 6, 14, long - 14);
        const across = wide * (0.3 + 0.4 * luck(576));
        const p = on(back ? long - along : along, across);
        const { dx, dz } = run(along, across);
        if (good(p.x, p.z) && tilt(p.x, p.z, 2.5) < 0.05 && !cleared(p.x, p.z))
          yard.put(
            p.x,
            t.height(p.x, p.z),
            p.z,
            'wagon',
            facing(dx, dz) + (luck(577) < 0.5 ? Math.PI : 0) + (luck(578) - 0.5) * 0.7,
            1,
            luck(579),
          );
      }
    }

    if ((use === SPROUTING || use === ROOTS) && luck(581) < 0.6) {
      const p = on(long * (0.3 + 0.4 * luck(582)), wide * (0.35 + 0.3 * luck(583)));
      if (good(p.x, p.z))
        yard.put(p.x, t.height(p.x, p.z), p.z, 'scarecrow', luck(584) * Math.PI * 2, 1, luck(585));
    }

    if (use === PASTURE) {
      if (luck(586) < 0.4) {
        const along = 14 + (long - 28) * luck(587);
        const p = on(along, 4.5);
        const { dx, dz } = run(along, 4.5);
        if (good(p.x, p.z) && tilt(p.x, p.z, 2) < 0.08)
          yard.put(p.x, t.height(p.x, p.z), p.z, 'trough', Math.atan2(-dz, dx), 1, luck(588));
      }
      // Rocks too big to move.
      const rocks = Math.floor(luck(589) * 6 * stony(t.height(c.x, c.z)));
      for (let k = 0; k < rocks; k++) {
        const p = on(long * hash2(k, id, 590 + r), wide * hash2(k, id, 1590 + r));
        if (good(p.x, p.z)) rock(p.x, p.z, hash2(k, id, 2590 + r), 0.45 + 0.8 * hash2(k, id, 3590 + r) ** 2);
      }
    }
  };

  const rock = (x: number, z: number, luck: number, scale: number): void =>
    yard.put(
      x,
      t.height(x, z) - 0.06 - tilt(x, z, 1.5) * 0.4 * scale,
      z,
      luck < 0.55 ? 'boulder' : 'slab',
      luck * 97,
      scale,
      (luck * 13) % 1,
    );

  /** A building in a corner of a block, near the track if there is one, on ground that is level enough. */
  const building = (b: number, r: number, use: number): void => {
    const [left, right, top, bottom] = [blockEdge(b, r), blockEdge(b + 1, r), rowEdge(r), rowEdge(r + 1)];
    const above = laneAt(left + 20, r);
    const below = laneAt(left + 20, r + 1);
    for (let k = 0; k < 3; k++) {
      const up = above !== below ? above : hash2(b, r, 601 + k) < 0.5;
      const u =
        hash2(b, r, 604 + k) < 0.5 ? left + 13 + 6 * hash2(b, r, 607) : right - 13 - 6 * hash2(b, r, 607);
      const v = up ? top + 13 + 3 * hash2(b, r, 608) : bottom - 13 - 3 * hash2(b, r, 608);
      const p = fromPlots(u, v);
      const q = fromPlots(u, v + (up ? -1 : 1));
      const near = war(p.x, p.z);
      const luck = hash2(b, r, 609);
      const kind = luck < 0.12 + 0.7 * near ? 'ruin' : use === PASTURE && luck > 0.62 ? 'shelter' : 'barn';
      const turn = facing(q.x - p.x, q.z - p.z) + (hash2(b, r, 610) - 0.5) * 0.16;
      let low = Infinity;
      let high = -Infinity;
      let open = true;
      for (const [i, j] of [
        [0, 0],
        [-3.6, -3.6],
        [3.6, -3.6],
        [-3.6, 3.6],
        [3.6, 3.6],
      ] as const) {
        const x = p.x + Math.cos(turn) * i + Math.sin(turn) * j;
        const z = p.z - Math.sin(turn) * i + Math.cos(turn) * j;
        const y = t.height(x, z);
        low = Math.min(low, y);
        high = Math.max(high, y);
        open &&= t.farmed(x, z) > 0.5 && free(x, z, 6) && t.mask(TREES, x, z) < 0.05;
      }
      if (!open || high - low > (kind === 'barn' ? 0.75 : 0.55)) continue;
      // A barn stands on stones that reach down to the ground on the low side. The others stand in the middle of it.
      yard.put(p.x, kind === 'barn' ? high - 0.2 : (low + high) / 2, p.z, kind, turn, 1, hash2(b, r, 611));
      return;
    }
  };

  // ---- the fields, block by block
  const corner = Math.ceil((WORLD_SIZE / 2) * Math.SQRT2);
  const from = blockAt(-corner, -corner);
  const to = blockAt(corner, corner);
  for (let r = from.r; r <= to.r; r++) {
    const top = rowEdge(r);
    const bottom = rowEdge(r + 1);
    for (let b = from.b - 1; b <= to.b + 1; b++) {
      const left = blockEdge(b, r);
      const right = blockEdge(b + 1, r);
      let farmed = 0;
      for (const i of [0, 0.5, 1])
        for (const j of [0, 0.5, 1]) {
          const p = fromPlots(left + (right - left) * i, top + (bottom - top) * j);
          if (Math.max(Math.abs(p.x), Math.abs(p.z)) < WORLD_SIZE / 2)
            farmed = Math.max(farmed, t.farmed(p.x, p.z));
        }
      if (farmed < 0.5) continue;

      const id = b * 64 + r * 8192;
      const above = laneAt((left + right) / 2, r);
      if (rowBorder(b, r) === 'built') {
        const v = top + (above ? LANE_SIDE : 0);
        border(left, v, right, v, id);
      }
      // Leave the farm tracks open at both ends.
      const start = laneAt(left, r) ? LANE_SIDE + 0.4 : 0;
      const end = laneAt(left, r + 1) ? LANE_SIDE + 0.4 : 0;
      if (blockBorder(b, r) === 'built') border(left, top + start, left, bottom - end, id + 1);

      const { strips, turned } = stripsIn(b, r);
      const across = turned ? right - left : bottom - top;
      for (let k = 0; k < strips; k++) {
        const f = k / strips;
        if (k > 0 && stripBorder(b, k, r) === 'built') {
          const c = (turned ? left : top) + across * f;
          if (turned) border(c, top + start, c, bottom - end, id + 1 + k);
          else border(left, c, right, c, id + 1 + k);
        }
        const at: Strip = (i, j) => {
          const c = f + j / strips;
          return turned
            ? fromPlots(left + (right - left) * c, top + (bottom - top) * i)
            : fromPlots(left + (right - left) * i, top + (bottom - top) * c);
        };
        const p = at(0.5, 0.5);
        if (Math.max(Math.abs(p.x), Math.abs(p.z)) < WORLD_SIZE / 2) field(at, b * 16 + k, r);
        // Stones off the fields, heaped up where two of them meet.
        if (hash2(b * 16 + k, r, 612) < 0.1 + 0.35 * stony(t.height(p.x, p.z))) {
          const q = at(hash2(b * 16 + k, r, 613) < 0.5 ? 0.05 : 0.95, 0.06);
          if (t.farmed(q.x, q.z) > 0.6 && free(q.x, q.z, 1) && tilt(q.x, q.z, 2) < 0.3)
            yard.put(
              q.x,
              t.height(q.x, q.z) - 0.04,
              q.z,
              'cairn',
              hash2(b * 16 + k, r, 614) * 6.283,
              0.6 + 0.6 * hash2(b * 16 + k, r, 615),
              hash2(b * 16 + k, r, 616),
            );
        }
      }
      if (hash2(b, r, 600) < 0.72) {
        const p = fromPlots(left + 16, top + 16);
        building(b, r, plotAt(p.x, p.z).use);
      }
    }
  }

  // ---- rough land: rocks that rolled down or were left by the ice
  const CELL = 16;
  const half = Math.floor(WORLD_SIZE / 2 / CELL);
  for (let j = -half; j < half; j++)
    for (let i = -half; i < half; i++) {
      const luck = hash2(i, j, 621);
      if (luck > 0.3) continue;
      const x = (i + hash2(i, j, 622)) * CELL;
      const z = (j + hash2(i, j, 623)) * CELL;
      if (t.farmed(x, z) > 0.2) continue;
      const y = t.height(x, z);
      if (y > 420 || waterLevel(x, z, y) !== undefined) continue;
      const trees = t.mask(TREES, x, z);
      const steep = tilt(x, z, 4);
      const much =
        0.012 +
        0.22 * t.mask(SCREE, x, z) +
        0.09 * smoothstep(0.18, 0.5, steep) * (1 - smoothstep(0.75, 1, steep));
      if (luck > much || trees > 0.6 || steep > 0.95 || !free(x, z)) continue;
      const size = hash2(i, j, 626);
      rock(x, z, hash2(i, j, 627), 0.4 + 1.5 * size ** 3 * smoothstep(0, 0.3, steep + 0.06));
    }

  // ---- timber, stacked beside the road where it runs through woods, in gaps between the trees
  const road = samplePath(
    ROAD.points.map(([x = 0, z = 0]) => ({ x, z })),
    12,
  );
  let last = -Infinity;
  for (let i = 1; i < road.length - 1; i++) {
    const p = road[i]!;
    if (p.s - last < 90 + 160 * hash2(i, 0, 631) || Math.max(Math.abs(p.x), Math.abs(p.z)) > 4000) continue;
    const a = road[i - 1]!;
    const b = road[i + 1]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / long;
    const dz = (b.z - a.z) / long;
    const side = hash2(i, 1, 631) < 0.5 ? -1 : 1;
    const x = p.x - dz * side * 7.6;
    const z = p.z + dx * side * 7.6;
    if (t.wooded(x, z) < 0.35 || t.way(x, z).road < 6.8 || tilt(x, z, 2.5) > 0.2) continue;
    const at = (v: number): number => Math.floor((v + WORLD_SIZE / 2) / TREE_TILE);
    const trees = treesInTile(t, at(x), at(z));
    let room = true;
    for (let o = 0; o < trees.length; o += TREE_STRIDE) {
      const ex = trees[o]! - x;
      const ez = trees[o + 2]! - z;
      room &&= Math.abs(ex * dx + ez * dz) > 2.9 || Math.abs(ex * dz - ez * dx) > 1.5;
    }
    if (!room) continue;
    const slope = (t.height(x + dx * 2, z + dz * 2) - t.height(x - dx * 2, z - dz * 2)) / 4;
    yard.put(x, t.height(x, z) - 0.03, z, 'trunks', Math.atan2(-dz, dx), 1, hash2(i, 2, 631), slope);
    last = p.s;
  }

  // ---- what each place has put around itself
  for (const site of sites)
    for (const [i, work] of (site.farm ?? []).entries()) {
      const kind = FARM_KINDS.find((k) => k === work.what);
      if (!kind) throw new Error(`Nothing on a farm is called "${work.what}"`);
      const id = Math.round(site.x) * 97 + Math.round(site.z) * 13 + i;
      const spots = work.points.map(([x = 0, z = 0]) => fromSite(site, x, z));
      if (kind === 'wall' || kind === 'fence') {
        const worn = work.worn ?? 0;
        for (let leg = 0; leg + 1 < spots.length; leg++) {
          const a = spots[leg]!;
          const b = spots[leg + 1]!;
          const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / PIECE));
          pieces(
            n,
            id * 8 + leg,
            (f) => ({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }),
            (k) => {
              const luck = hash2(k + leg * 64, id, 641);
              return luck < worn * 0.45 ? undefined : luck < worn ? `${kind}-fallen` : kind;
            },
          );
        }
        continue;
      }
      const stand = work.every === undefined ? spots : samplePath(spots, work.every);
      const soft = kind === 'haycock' || kind === 'stook';
      for (const [k, p] of stand.entries()) {
        const luck = hash2(k, id, 642);
        // Nobody hangs up hay with a ruler.
        const x = p.x + (soft ? 1.6 * (hash2(k, id, 643) - 0.5) : 0);
        const z = p.z + (soft ? 1.6 * (hash2(k, id, 644) - 0.5) : 0);
        yard.put(
          x,
          t.height(x, z) - (soft ? 0.04 : 0),
          z,
          kind,
          work.turn === undefined ? luck * Math.PI * 14 : -site.heading - (work.turn * Math.PI) / 180,
          (work.scale ?? 1) * (soft ? 0.84 + 0.3 * hash2(k, id, 645) : 1),
          luck,
        );
      }
    }
  return yard.finish();
};

const made = new WeakMap<Terrain, Map<string, Farm>>();
/** Everything people have put on this land, in its fields and around these places. Worked out once. */
export const farmOf = (t: Terrain, sites: readonly Site[] = []): Farm => {
  let farms = made.get(t);
  if (!farms) made.set(t, (farms = new Map<string, Farm>()));
  const key = JSON.stringify(sites.map((s) => [s.x, s.z, s.heading, s.farm, s.cleared]));
  let f = farms.get(key);
  if (!f) farms.set(key, (f = lay(t, sites)));
  return f;
};

/** Goes through everything in the squares of the map that are within reach. `o` is where its numbers start. */
export const eachNear = (
  { things, starts }: Farm,
  x: number,
  z: number,
  reach: number,
  each: (things: Float32Array, o: number) => void,
): void => {
  const at = (v: number): number => clamp(Math.floor((v + WORLD_SIZE / 2) / TILE), 0, TILES - 1);
  for (let j = at(z - reach); j <= at(z + reach); j++)
    for (let i = at(x - reach); i <= at(x + reach); i++) {
      const k = j * TILES + i;
      for (let n = starts[k]!; n < starts[k + 1]!; n++) each(things, n * FARM_STRIDE);
    }
};
