import { clamp, smoothstep } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { standAt, type Place, type Spot } from '#features/places/api.ts';
import type { Point } from './route.ts';

/** The way from the street into a house, or out of it. */
export interface Doorway {
  readonly spot: Spot;
  /** Where the steps begin, a metre before the door. */
  readonly step: Point;
  /** Out of sight. */
  readonly inside: Point;
  readonly long: number;
  readonly up: number;
}

/** Nearer than this to the spot inside, nobody can see them any more. */
const HIDDEN = 0.6;
/** Metres after the first step at which they start to climb, and at which they are up. */
const CLIMB = [0.2, 0.95] as const;

const made = new WeakMap<Place, readonly Doorway[]>();

export const doorways = (place: Place): readonly Doorway[] => {
  let all = made.get(place);
  if (!all) {
    all = Object.values(place.spots ?? {}).flatMap((spot) => {
      if (!spot.door) return [];
      const step = fromSite(place, spot.door.x, spot.door.z);
      const inside = standAt(place, spot);
      const long = Math.hypot(inside.x - step.x, inside.z - step.z);
      return [{ spot, step, inside, long, up: spot.door.up ?? 0 }];
    });
    made.set(place, all);
  }
  return all;
};

export const hides = (d: Doorway, p: Point): boolean =>
  Math.hypot(d.inside.x - p.x, d.inside.z - p.z) < HIDDEN;

/** How many metres of the way in somebody has behind them, or nothing when they are somewhere else. */
const along = (d: Doorway, p: Point): number | undefined => {
  const x = (d.inside.x - d.step.x) / d.long;
  const z = (d.inside.z - d.step.z) / d.long;
  const t = clamp((p.x - d.step.x) * x + (p.z - d.step.z) * z, 0, d.long);
  const off = Math.hypot(p.x - d.step.x - x * t, p.z - d.step.z - z * t);
  // Somebody who only walks past the house is not on it.
  return off < (t > 0 ? 0.5 : 0.25) ? t : undefined;
};

/** They are on their way through it. */
export const goesThrough = (d: Doorway, p: Point): boolean => along(d, p) !== undefined && !hides(d, p);

/** How far above the ground the steps have brought them. */
export const climbed = (d: Doorway, p: Point): number => {
  const t = d.up > 0 ? along(d, p) : undefined;
  return t === undefined ? 0 : d.up * smoothstep(...CLIMB, t);
};
