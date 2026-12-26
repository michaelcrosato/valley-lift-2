import { clamp, quatToHeading, wrapAngle } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import type { Cabin } from '#features/flight/api.ts';
import type { BodyData } from '#features/physics/api.ts';
import type { CartData } from './api.ts';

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
  /** Where the craft stood when this was worked out. */
  readonly craft: Stop;
}

/** Short enough pieces that the cart moves at an even pace along them. */
const STEPS = 48;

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

/** The round between the pile and whichever cabin door is nearer to it. The cart stops along the craft at the door. */
export const roundTo = (pile: Stop, body: Readonly<BodyData>, cabin: Cabin): Round => {
  const heading = quatToHeading(body.q);
  const at = { x: body.p.x, z: body.p.z, heading };
  const doors = ([-1, 1] as const).map((side) => ({
    side,
    ...fromSite(at, cabin.door.x * side, cabin.door.z),
  }));
  const far = (d: { x: number; z: number }): number => Math.hypot(d.x - pile.x, d.z - pile.z);
  const near = far(doors[0]!) < far(doors[1]!) ? doors[0]! : doors[1]!;
  // Along the craft one way or the other, whichever makes the shorter loop.
  const [one, two] = [0, Math.PI].map((turn): Round => {
    const door = { x: near.x, z: near.z, heading: wrapAngle(heading + turn) };
    return { pile, door, side: near.side, there: long(pile, door), back: long(door, pile), craft: at };
  });
  return two!.there + two!.back < one!.there + one!.back - 0.05 ? two! : one!;
};

/** Whether a craft still stands where a round was made for. */
export const fits = ({ craft }: Round, body: Readonly<BodyData>): boolean =>
  Math.hypot(craft.x - body.p.x, craft.z - body.p.z) < 0.15 &&
  Math.abs(wrapAngle(craft.heading - quatToHeading(body.q))) < 0.05;

/** How hard a cart is to get going and to stop, m/s2. */
const PUSH = 1.5;

/**
 * Moves the cart toward the pile or the door at up to `pace` metres a second. True when it is there. It keeps on the way
 * it faces, unless it has only just set out.
 */
export const drive = (
  c: Pick<CartData, 'round' | 'u' | 'u0' | 'v'>,
  to: 'pile' | 'door',
  pace: number,
  dt: number,
): boolean => {
  const { round } = c;
  if (!round) return to === 'pile';
  const goal = to === 'door' ? (c.u <= 1 ? 1 : 2) : c.u < 0.5 ? 0 : 2;
  const first = Math.max(0, Math.min(goal, 1) - c.u) * round.there;
  const left =
    goal < c.u ? c.u * round.there : first + (goal - Math.max(c.u, 1)) * (goal > 1 ? round.back : 0);
  if (left < 0.004) {
    c.v = 0;
    c.u = goal === 1 ? 1 : 0;
    // Round again: the two ends of the loop are the same spot.
    if (goal === 2) c.u0 = 0;
    return goal === 1 ? to === 'door' : to === 'pile';
  }
  c.v = Math.min(c.v + PUSH * dt, pace, Math.sqrt(2 * PUSH * left));
  const by = (c.v * dt) / (c.u < 1 || goal <= 1 ? round.there : round.back);
  c.u = goal < c.u ? Math.max(goal, c.u - by) : Math.min(goal, c.u + by);
  return false;
};
