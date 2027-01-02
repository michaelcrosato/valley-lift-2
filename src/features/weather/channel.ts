import { clamp, smoothstep } from '#kernel/index.ts';

/** How the land around a spot steers the wind. */
export interface Channel {
  /** Which way the valley runs there, as a unit vector: x east, z south. It has no front or back. */
  x: number;
  z: number;
  /** 0 in the open or in a bowl, 1 between two walls. */
  closed: number;
  /** How close and how high the nearest wall is, 0 to 1. Air is rough beside rock. */
  wall: number;
}

/** Directions to look across, in half a circle, and how far. */
const WAYS = 8;
const REACH = [45, 85, 130, 190, 260] as const;
const across = Array.from({ length: WAYS }, (_, i) => {
  const a = (i * Math.PI) / WAYS;
  // The double angle makes north and south the same way, so that opposite looks add up.
  return { x: Math.cos(a), z: Math.sin(a), cos: Math.cos(2 * a), sin: Math.sin(2 * a) };
});

/**
 * Looks at the land on all sides from a height. Where it rises on two opposite sides and not on the other two, the air
 * has only one way to go.
 */
export const channelAt = (
  out: Channel,
  height: (x: number, z: number) => number,
  x: number,
  y: number,
  z: number,
): Channel => {
  let cos = 0;
  let sin = 0;
  out.wall = 0;
  /** How much of a wall there is that way, 0 to 1. One further off has to be higher to count for as much. */
  const look = (dx: number, dz: number): number => {
    let most = 0;
    for (const d of REACH) {
      const rise = height(x + dx * d, z + dz * d) - y;
      if (rise <= 0) continue;
      most = Math.max(most, clamp(rise / (8 + d * 0.3), 0, 1) * (1 - d / 560));
      if (d === REACH[0]) out.wall = Math.max(out.wall, smoothstep(0, 26, rise));
    }
    return most;
  };
  for (const w of across) {
    // One wall alone does not make a valley.
    const both = Math.min(look(w.x, w.z), look(-w.x, -w.z));
    cos += both * w.cos;
    sin += both * w.sin;
  }
  const strong = Math.hypot(cos, sin);
  out.closed = smoothstep(0.12, 1.15, strong);
  // The walls stand across, so the valley runs a quarter turn from there.
  const a = strong > 1e-6 ? Math.atan2(sin, cos) / 2 + Math.PI / 2 : 0;
  out.x = Math.cos(a);
  out.z = Math.sin(a);
  return out;
};
