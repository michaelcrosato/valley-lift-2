import type { PathSample } from './path.ts';

/**
 * Roads are stored as a map of how far each spot is from the middle of the nearest one, minus on its left and plus on
 * its right. Read between the cells, such a map gives a crisp road from cells wider than the road itself.
 *
 * Two lines that come close to each other need a map each, or the space between them would look like a third. So there
 * is one for gravel roads and two for tracks. The fourth says where there is any road at all, because past the end of a
 * line left and right mean nothing.
 */
export const WAYS = 4;
export const ROADS = 0;
export const TRACKS = [1, 2] as const;
export const ANY = 3;

/** Metres from the middle of a road to the edge of its gravel, and to the middle of the ditch beside it. */
export const ROAD_HALF = 2.7;
export const DITCH = 3.9;
/** Half the distance between two wheels, and half the width of a rut. */
export const WHEELS = 0.82;
export const RUT = 0.24;

/** Stored steps in a metre. The furthest that can be stored is about 32 m, and anything further is stored as that. */
export const WAY_STEPS = 4;

export const packWay = (metres: number): number =>
  Math.max(0, Math.min(255, Math.round(127.5 + metres * WAY_STEPS)));
export const unpackWay = (stored: number): number => (stored - 127.5) / WAY_STEPS;

/**
 * Where a spot is from a line, given the sample nearest to it: metres, minus on the left and plus on the right, and
 * whether the line has already ended there.
 */
export const beside = (
  line: readonly PathSample[],
  nearest: number,
  x: number,
  z: number,
): { off: number; past: boolean } => {
  let best = Infinity;
  let side = 1;
  let past = false;
  for (const i of [nearest - 1, nearest]) {
    const a = line[i];
    const b = line[i + 1];
    if (!a || !b) continue;
    const ux = b.x - a.x;
    const uz = b.z - a.z;
    const px = x - a.x;
    const pz = z - a.z;
    const u = (px * ux + pz * uz) / (ux * ux + uz * uz);
    const t = Math.max(0, Math.min(1, u));
    const d = Math.hypot(px - ux * t, pz - uz * t);
    if (d >= best) continue;
    best = d;
    side = ux * pz - uz * px >= 0 ? 1 : -1;
    past = (i === 0 && u < 0) || (i === line.length - 2 && u > 1);
  }
  return { off: best * side, past };
};
