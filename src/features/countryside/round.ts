import type { World } from '#kernel/index.ts';
import { eachNear, FARM_KINDS, FARM_STRIDE, type FarmKind } from '#world/farm.ts';
import type { Point, Wall } from '#features/people/api.ts';
import { Countryside } from './api.ts';

/** What stands in somebody's way on foot, along its own x and z in metres. A gate does not: they open it. */
const TAKES: Partial<Record<FarmKind, readonly [wide: number, long: number]>> = {
  wall: [3, 0.55],
  'wall-fallen': [3, 0.9],
  fence: [3, 0.2],
  'fence-fallen': [3, 0.2],
  barn: [5.6, 6.6],
  shelter: [7.2, 3.8],
  ruin: [6, 7.4],
  haycock: [1.6, 1.6],
  stook: [1.3, 1.3],
  boulder: [1.7, 1.4],
  slab: [2.2, 1.6],
  cairn: [2.3, 1.8],
  trough: [2.7, 0.6],
  wagon: [1.9, 3.8],
  'wagon-lame': [2.6, 3.8],
  scarecrow: [0.5, 0.5],
  trunks: [4.6, 1.6],
};
/** Anything small further than this from the straight line will not be met. */
const ASIDE = 5;
/** So far to either side of the way a wall is looked at, to find its end or a gap in it. */
const ALONG = 45;

const offLine = (a: Point, b: Point, x: number, z: number): number => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
};

/** What stands in the fields between two spots. Pieces of a wall that meet end to end are one wall. */
export const round = (world: World, from: Point, to: Point): Wall[] => {
  const out: Wall[] = [];
  let last: { turn: number; x: number; z: number; ex: number; ez: number } | undefined;
  const { farm, left } = world.use(Countryside);
  const reach = Math.hypot(to.x - from.x, to.z - from.z) / 2 + ALONG;
  eachNear(farm, (from.x + to.x) / 2, (from.z + to.z) / 2, reach, (t, o) => {
    const kind = FARM_KINDS[t[o + 3]!]!;
    const takes = TAKES[kind];
    if (!takes || left[o / FARM_STRIDE] === 0) return;
    const [x = 0, , z = 0, , turn = 0, scale = 1] = t.subarray(o, o + FARM_STRIDE);
    if (!/^(wall|fence)/.test(kind)) {
      if (offLine(from, to, x, z) < ASIDE)
        out.push({ x, z, heading: -turn, wide: takes[0] * scale, long: takes[1] * scale });
      return;
    }
    // Its own x runs along the wall.
    const half = (takes[0] * scale) / 2;
    const [ux, uz] = [Math.cos(turn), -Math.sin(turn)];
    const [ax, az] = [x - ux * half, z - uz * half];
    const goesOn =
      last !== undefined &&
      Math.abs(last.turn - turn) < 0.02 &&
      Math.hypot(last.ex - ax, last.ez - az) < 0.4 &&
      out.length > 0;
    if (!goesOn || !last) last = { turn, x: ax, z: az, ex: 0, ez: 0 };
    last.ex = x + ux * half;
    last.ez = z + uz * half;
    const whole = {
      x: (last.x + last.ex) / 2,
      z: (last.z + last.ez) / 2,
      heading: -turn,
      wide: Math.hypot(last.ex - last.x, last.ez - last.z),
      long: takes[1],
    };
    if (goesOn) out[out.length - 1] = whole;
    else out.push(whole);
  });
  return out;
};
