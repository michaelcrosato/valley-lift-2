import { clamp, type Vec3 } from '#kernel/index.ts';

/** Something open, or with a lid that does not fit. What is in it leans, swings back, and goes over the rim. Metres. */
export interface Open {
  /** Half as wide as it is, how deep it is filled, and how far that is below the rim then. */
  readonly half: number;
  readonly deep: number;
  readonly rim: number;
}
/**
 * How the top of it lies: metres up for each metre to the right, and for each metre aft, in the axes of the craft, and how
 * quickly that changes.
 */
export interface Wave {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

const G = 9.81;
/** How soon a wave dies away: 0 never, 1 at once. Soup is thicker than water. */
const THICK = 0.06;
/** Share of it that goes over in a second, for a wave that stands a metre above the rim. It goes by the power of 1.5. */
const SPILLS = 90;
/** What goes over takes its swing along, 1/s. */
const CALMS = 4;
/** Nothing stands more steeply than this in a pot. */
const STEEPEST = 1.6;

/** Radians per second at which it swings by itself. */
export const swings = ({ half, deep }: Open): number =>
  Math.sqrt((1.841 * G * Math.tanh((1.841 * deep) / half)) / half);

/** How far the highest point of it is above the rim, metres. Below nothing it is still in the pot. */
export const above = ({ half, deep, rim }: Open, { x, z }: Wave, level: number): number =>
  half * Math.hypot(x, z) - rim - (1 - level) * deep;

/**
 * One step on. `felt` is what everything in there feels to push it, m/s² in the axes of the craft: 9.81 upwards while it
 * hangs still in the air. `level` is how much is left, 0 to 1. Returns what goes over the rim.
 *
 * In a helicopter that leans into its flight soup stays level with the floor, because the rotor pulls straight up through
 * it. What makes it slop is a jerk, a slide, a gust, a turn that is not flown clean, and the ground.
 */
export const slop = (of: Open, w: Wave, level: number, felt: Readonly<Vec3>, dt: number): number => {
  const own = swings(of);
  const stiff = (own * own) / G;
  const drag = 2 * THICK * own;
  w.vx -= (stiff * (felt.x + w.x * felt.y) + drag * w.vx) * dt;
  w.vz -= (stiff * (felt.z + w.z * felt.y) + drag * w.vz) * dt;
  w.x = clamp(w.x + w.vx * dt, -STEEPEST, STEEPEST);
  w.z = clamp(w.z + w.vz * dt, -STEEPEST, STEEPEST);
  const over = above(of, w, level);
  if (over <= 0) return 0;
  const calms = Math.exp(-CALMS * dt);
  w.vx *= calms;
  w.vz *= calms;
  return Math.min(level, SPILLS * over ** 1.5 * dt);
};
