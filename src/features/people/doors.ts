import { clamp, smoothstep } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { standAt, type Place, type Spot } from '#features/places/api.ts';
import type { Point } from './route.ts';

/** The way from the street into a house, or out of it. */
export interface Doorway {
  readonly spot: Spot;
  /** Where the steps begin, a metre before the door. */
  readonly step: Point;
  /** Right behind the door, out of sight. */
  readonly inside: Point;
  /** The way on from there, corner by corner, when the spot is somewhere else in the house. The spot is the last. */
  readonly on: readonly Point[];
  readonly long: number;
  /** How high above the ground the sill of the door is. */
  readonly up: number;
  /** Where one can look into the room from outside, and how high its floor is. */
  readonly hatch: (Point & { readonly up: number }) | undefined;
}

/** Nearer than this to the spot inside, nobody can see them any more. */
const HIDDEN = 0.6;
/** So far from the middle of the way on through a house they are still on it. */
const ASIDE = 0.35;
/** Everybody nearer than this to a spot behind a hatch is in that room, and seen. */
const SHOWS = 2.3;
/** Metres after the first step at which they start to climb, and at which they are up. */
const CLIMB = [0.2, 0.95] as const;

const made = new WeakMap<Place, readonly Doorway[]>();

export const doorways = (place: Place): readonly Doorway[] => {
  let all = made.get(place);
  if (!all) {
    all = Object.values(place.spots ?? {}).flatMap((spot) => {
      const { door } = spot;
      if (!door) return [];
      const { x, z } = standAt(place, spot);
      const step = fromSite(place, door.x, door.z);
      const [inside, ...on] = [...(door.via ?? []).map((v) => fromSite(place, v.x, v.z)), { x, z }];
      const long = Math.hypot(inside.x - step.x, inside.z - step.z);
      const { seen, up = 0 } = door;
      const hatch = seen && { ...fromSite(place, seen.x, seen.z), up: seen.up };
      return [{ spot, step, inside: inside, on, long, up, hatch }];
    });
    made.set(place, all);
  }
  return all;
};

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
/** How far somebody is from the straight line between two spots. */
const beside = (a: Point, b: Point, p: Point): number => {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};

/** How many corners of the way on they have behind them: none right behind the door. Undefined when they are not in there. */
const behind = (d: Doorway, p: Point): number | undefined => {
  if (far(d.inside, p) < HIDDEN) return 0;
  const i = d.on.findIndex((to, k) => beside(k > 0 ? d.on[k - 1]! : d.inside, to, p) < ASIDE);
  return i < 0 ? undefined : i + 1;
};

/** That is somewhere in the house behind this door. */
export const holds = (d: Doorway, p: Point): boolean => behind(d, p) !== undefined;
const shows = (d: Doorway, p: Point): boolean =>
  d.hatch !== undefined && far(d.on.at(-1) ?? d.inside, p) < SHOWS;
/** Nobody can see them in there. */
export const hides = (d: Doorway, p: Point): boolean => holds(d, p) && !shows(d, p);

/** From the step outside to a spot in the house, or from there out to the step. */
export const wayIn = (d: Doorway, to: Point): Point[] => {
  const n = behind(d, to) ?? 0;
  return [d.step, ...[d.inside, ...d.on].slice(0, n), { x: to.x, z: to.z }];
};
export const wayOut = (d: Doorway, from: Point): Point[] => wayIn(d, from).reverse().slice(1);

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
export const goesThrough = (d: Doorway, p: Point): boolean => along(d, p) !== undefined && !holds(d, p);

/** How far above the ground the steps have brought them. */
export const climbed = (d: Doorway, p: Point): number => {
  if ((behind(d, p) ?? 0) > 0) return d.hatch && shows(d, p) ? d.hatch.up : d.up;
  if (d.up <= 0) return 0;
  const t = along(d, p);
  return t === undefined ? 0 : d.up * smoothstep(...CLIMB, t);
};
