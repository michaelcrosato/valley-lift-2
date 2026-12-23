import { clamp, headingToQuat, quatToHeading, rotate3, vec3, wrapAngle } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { type Place } from '#features/places/api.ts';
import type { BodyData } from '#features/physics/api.ts';
import type { Cabin } from './api.ts';

/** Two people behind a hand cart: metres a second without and with a load, and seconds to shift a crate across. */
const EMPTY = 3;
const LADEN = 2.25;
const SHIFT = 0.75;

export interface Stop {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

/**
 * The way the cart goes round: from the pile (0) to the cabin door (1) and on to the pile again (2). It is a loop, so
 * the cart never has to back up or turn on the spot.
 */
export interface Round {
  readonly pile: Stop;
  readonly door: Stop;
  /** Which side of the cabin it comes to: -1 left, 1 right. */
  readonly side: -1 | 1;
  /** Metres there and back. */
  readonly there: number;
  readonly back: number;
}

const STEPS = 20;

const curve = (a: Stop, b: Stop, t: number): Stop => {
  const reach = clamp(Math.hypot(b.x - a.x, b.z - a.z) * 1.25, 3.2, 9);
  const s = 1 - t;
  const h1 = s * s * (1 + 2 * t);
  const h2 = s * s * t * reach;
  const h3 = t * t * (3 - 2 * t);
  const h4 = -t * t * s * reach;
  const g1 = 6 * t * (t - 1);
  const g2 = s * (1 - 3 * t) * reach;
  const g4 = t * (3 * t - 2) * reach;
  const [ax, az, bx, bz] = [
    Math.sin(a.heading),
    -Math.cos(a.heading),
    Math.sin(b.heading),
    -Math.cos(b.heading),
  ];
  const dx = g1 * (a.x - b.x) + g2 * ax + g4 * bx;
  const dz = g1 * (a.z - b.z) + g2 * az + g4 * bz;
  return {
    x: h1 * a.x + h2 * ax + h3 * b.x + h4 * bx,
    z: h1 * a.z + h2 * az + h3 * b.z + h4 * bz,
    heading: Math.atan2(dx, -dz),
  };
};

const long = (a: Stop, b: Stop): number => {
  let sum = 0;
  let p = curve(a, b, 0);
  for (let i = 1; i <= STEPS; i++) {
    const q = curve(a, b, i / STEPS);
    sum += Math.hypot(q.x - p.x, q.z - p.z);
    p = q;
  }
  return sum;
};

/** Where the cart is `u` of the way round, 0 to 2, at an even pace. */
export const along = (r: Round, u: number): Stop => {
  const [a, b, length, share] = u < 1 ? [r.pile, r.door, r.there, u] : [r.door, r.pile, r.back, u - 1];
  if (share <= 0) return a;
  if (share >= 1) return b;
  let left = share * length;
  let p = curve(a, b, 0);
  for (let i = 1; i <= STEPS; i++) {
    const q = curve(a, b, i / STEPS);
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (left <= d) return curve(a, b, (i - 1 + left / d) / STEPS);
    left -= d;
    p = q;
  }
  return b;
};

const spot = vec3();

/** The stop beside a cabin door. The cart stands along the craft, so a crate slides straight across. */
const beside = (
  body: Readonly<BodyData>,
  cabin: Cabin,
  side: -1 | 1,
): { x: number; z: number; heading: number } => {
  const heading = quatToHeading(body.q);
  rotate3(spot, headingToQuat(heading), vec3(cabin.door.x * side, 0, cabin.door.z));
  return { x: body.p.x + spot.x, z: body.p.z + spot.z, heading };
};

export const pileOf = (p: Place, freight: NonNullable<Place['freight']>): Stop => ({
  ...fromSite(p, freight.x, freight.z),
  heading: wrapAngle(p.heading + (freight.turn * Math.PI) / 180),
});

/** The shortest round between the pile and whichever door is nearer to it. */
export const roundTo = (pile: Stop, body: Readonly<BodyData>, cabin: Cabin): Round => {
  const doors = ([-1, 1] as const).map((side) => ({ side, ...beside(body, cabin, side) }));
  const far = (d: { x: number; z: number }): number => Math.hypot(d.x - pile.x, d.z - pile.z);
  const near = far(doors[0]!) < far(doors[1]!) ? doors[0]! : doors[1]!;
  // Along the craft either way, and past the pile either way: take the easiest of the four.
  let best: Round | undefined;
  for (const a of [0, Math.PI])
    for (const b of [0, Math.PI]) {
      const from = { ...pile, heading: wrapAngle(pile.heading + a) };
      const door = { x: near.x, z: near.z, heading: wrapAngle(near.heading + b) };
      const there = long(from, door);
      const back = long(door, from);
      if (!best || there + back < best.there + best.back - 0.05)
        best = { pile: from, door, side: near.side, there, back };
    }
  return best!;
};

export type Leg = 'fetch' | 'lift' | 'carry' | 'set';

/**
 * One crate's trip: the cart comes for it if it is at the other end, the crate is shifted on, taken across and shifted
 * off. Gives the seconds it takes and when each part ends.
 */
export const trip = (
  r: Round,
  way: 'in' | 'out',
  fetch: boolean,
): { seconds: number; ends: readonly number[] } => {
  const empty = fetch ? (way === 'in' ? r.back : r.there) / EMPTY : 0;
  const laden = (way === 'in' ? r.there : r.back) / LADEN;
  const seconds = empty + SHIFT + laden + SHIFT;
  return { seconds, ends: [empty, empty + SHIFT, empty + SHIFT + laden, seconds].map((s) => s / seconds) };
};

/** Which part of its trip a crate is in, how far through that part, and where that puts the cart. */
export const step = (
  r: Round,
  way: 'in' | 'out',
  fetch: boolean,
  progress: number,
): { leg: Leg; part: number; cart: number } => {
  const { ends } = trip(r, way, fetch);
  const [from, to] = way === 'in' ? [0, 1] : [1, 2];
  let start = 0;
  for (const [i, leg] of (['fetch', 'lift', 'carry', 'set'] as const).entries()) {
    const end = ends[i]!;
    if (progress < end || leg === 'set') {
      const part = clamp((progress - start) / Math.max(1e-6, end - start), 0, 1);
      // The cart eases off at the ends of its way.
      const eased = part * part * (3 - 2 * part) * 0.5 + part * 0.5;
      if (leg === 'fetch') return { leg, part, cart: way === 'in' ? 1 + eased : eased };
      return { leg, part, cart: leg === 'lift' ? from : leg === 'carry' ? from + eased : to };
    }
    start = end;
  }
  return { leg: 'set', part: 1, cart: to };
};

/** Seconds for the empty cart to go once round, for putting it away. */
export const EMPTY_PACE = EMPTY;
