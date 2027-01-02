import { clamp01, lerp } from '#kernel/index.ts';
import { RIVER, WORLD_SIZE } from './layout.ts';
import { alongPath, samplePath, type PathSample } from './path.ts';

export interface RiverSample extends PathSample {
  readonly level: number;
  readonly half: number;
  /** Direction the water flows. */
  readonly dx: number;
  readonly dz: number;
}

const levels = RIVER.map((p) => p.level);
const halves = RIVER.map((p) => p.half);

/** Metres from one of its points to the next. */
const STEP = 12;

/** The river's centre line every few metres. */
export const RIVER_LINE: readonly RiverSample[] = (() => {
  const line = samplePath(RIVER, STEP);
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    return {
      ...p,
      level: alongPath(levels, p.t),
      half: alongPath(halves, p.t),
      dx: (b.x - a.x) / l,
      dz: (b.z - a.z) / l,
    };
  });
})();

/**
 * For every square of the map, as soon as somebody asks: the few points of the river one of which is the nearest from anywhere
 * in it. Half the simulation asks for the water below it at every step, and the whole river is five hundred points long.
 */
const SQUARE = 48;
const ACROSS = Math.ceil(WORLD_SIZE / SQUARE);
interface Near {
  readonly points: readonly number[];
  /** There may be water somewhere in it. */
  readonly wet: boolean;
}
const nearBy: (Near | undefined)[] = [];
const ALL: Near = { points: RIVER_LINE.map((_, i) => i), wet: true };
/** Beyond its edge the water may reach so much further into the land, metres, where that is low enough. */
const OVER = 14;
const WIDEST = Math.max(...halves) + OVER;

const nearOf = (x: number, z: number): Near => {
  const col = Math.floor((x + WORLD_SIZE / 2) / SQUARE);
  const row = Math.floor((z + WORLD_SIZE / 2) / SQUARE);
  if (!(col >= 0 && row >= 0 && col < ACROSS && row < ACROSS)) return ALL;
  return (nearBy[row * ACROSS + col] ??= (() => {
    const [cx, cz] = [(col + 0.5) * SQUARE - WORLD_SIZE / 2, (row + 0.5) * SQUARE - WORLD_SIZE / 2];
    const far = RIVER_LINE.map((p) => Math.hypot(p.x - cx, p.z - cz));
    // From a corner the nearest one may be half a diagonal further off, and another one as much nearer.
    const least = far.reduce((a, b) => Math.min(a, b));
    const most = least + SQUARE * Math.SQRT2 + 0.01;
    return {
      points: ALL.points.filter((i) => far[i]! <= most),
      wet: least < WIDEST + SQUARE * Math.SQRT1_2 + STEP,
    };
  })());
};

/** The nearest point of the river, and how far away it is. It lies between two of the samples, mostly. */
export const nearestRiver = (x: number, z: number): { sample: RiverSample; distance: number } => {
  let at = 0;
  let d2 = Infinity;
  for (const i of nearOf(x, z).points) {
    const p = RIVER_LINE[i]!;
    const q = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (q < d2) {
      d2 = q;
      at = i;
    }
  }
  const p = RIVER_LINE[at]!;
  // On towards whichever of its neighbours the spot is beside.
  const on = (x - p.x) * p.dx + (z - p.z) * p.dz;
  const next = RIVER_LINE[at + (on < 0 ? -1 : 1)];
  if (!next) return { sample: p, distance: Math.sqrt(d2) };
  const [dx, dz] = [next.x - p.x, next.z - p.z];
  const k = clamp01(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz));
  const sample: RiverSample = {
    x: p.x + dx * k,
    z: p.z + dz * k,
    s: lerp(p.s, next.s, k),
    t: lerp(p.t, next.t, k),
    level: lerp(p.level, next.level, k),
    half: lerp(p.half, next.half, k),
    dx: lerp(p.dx, next.dx, k),
    dz: lerp(p.dz, next.dz, k),
  };
  return { sample, distance: Math.hypot(sample.x - x, sample.z - z) };
};

/** How fast the water runs in the middle of the river, m/s. Narrow water runs fast. */
export const midstream = (half: number): number => Math.min(4.2, 46 / half);
/** What share of that it loses on the way to its edge. In between, it is the square of how far out one is. */
export const SLOWS = 0.6;

/** How fast it runs so far from the middle, m/s. It is the same current that the picture shows. */
export const streamAt = ({ half }: Pick<RiverSample, 'half'>, distance: number): number =>
  midstream(half) * (1 - SLOWS * Math.min(1, distance / half) ** 2);

/**
 * The level of the river anywhere, also over the hills beside it: a soft average of the nearest stretch, so that it has no
 * creases far from the water. Mist and fog lie by it.
 */
export const riverOver = (x: number, z: number): number => {
  let sum = 0;
  let weight = 0;
  for (let k = 0; k < RIVER_LINE.length; k += 4) {
    const p = RIVER_LINE[k]!;
    const w = 1 / ((p.x - x) ** 2 + (p.z - z) ** 2 + 400) ** 2;
    sum += p.level * w;
    weight += w;
  }
  return sum / weight;
};

/** Height of the water at a spot, or undefined on dry land. */
export const waterLevel = (x: number, z: number, ground: number): number | undefined => {
  if (!nearOf(x, z).wet) return undefined;
  const { sample, distance } = nearestRiver(x, z);
  return distance < sample.half + OVER && ground < sample.level ? sample.level : undefined;
};
