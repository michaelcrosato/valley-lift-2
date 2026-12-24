import { RIVER } from './layout.ts';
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

/** The river's centre line every few metres. */
export const RIVER_LINE: readonly RiverSample[] = (() => {
  const line = samplePath(RIVER, 12);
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

/** The nearest point of the river, and how far away it is. */
export const nearestRiver = (x: number, z: number): { sample: RiverSample; distance: number } => {
  let best = RIVER_LINE[0]!;
  let d2 = Infinity;
  for (const p of RIVER_LINE) {
    const q = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (q < d2) {
      d2 = q;
      best = p;
    }
  }
  return { sample: best, distance: Math.sqrt(d2) };
};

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
  const { sample, distance } = nearestRiver(x, z);
  return distance < sample.half + 14 && ground < sample.level ? sample.level : undefined;
};
