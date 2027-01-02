import { approach, clamp, headingToQuat, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground, type Standing } from '#features/ground/api.ts';
import { gapTo, hullOf, type Point, type Wall } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import type { Beside, CartData } from './api.ts';
import { roadAt } from './road.ts';

/**
 * A cart with two wheels that one pushes by a bar. In its own axes its wheels touch the ground at 0, and what is ahead is
 * at -z. The ladder lies on it lengthwise.
 */
export const BAR = { x: 0, z: 1.86 } as const;
/** Where he stands to take the ladder off it, on either side. */
const BESIDE = { x: 0.86, z: -0.5 } as const;

/** A stroll with a load, m/s, and how quickly it gets there. */
const PUSHES = 1.25;
const GETS = 0.7;
/** How quickly it turns on the spot, radians a second, and while it rolls. */
const TURNS = 0.5;
const STEERS = 0.35;
/** Nearer than that he does not push it to a helicopter. */
const KEEPS = 1.6;

export interface CartAt extends Point {
  readonly y: number | null;
  readonly heading: number;
}
export const cartAt = (c: Readonly<CartData>): CartAt => {
  const { x, z, y } = roadAt(c.s, c.off);
  return { x, z, y, heading: c.heading };
};
export const beCart = (c: Readonly<CartData>, at: { readonly x: number; readonly z: number }): Point =>
  fromSite(cartAt(c), at.x, at.z);

/**
 * Beside it, on the side that is nearer to a spot. `heading` looks at it, and `along` the way he goes with the ladder on
 * his shoulder: that is the left one, so the cart is to his left.
 */
export interface BesideCart extends Point {
  readonly heading: number;
  readonly along: number;
}
export const besideCart = (c: Readonly<CartData>, to: Point): BesideCart => {
  const at = cartAt(c);
  const side = toSite(at, to.x, to.z).x < 0 ? -1 : 1;
  return {
    ...fromSite(at, BESIDE.x * side, BESIDE.z),
    heading: wrapAngle(at.heading - (side * Math.PI) / 2),
    along: wrapAngle(at.heading + (side < 0 ? Math.PI : 0)),
  };
};

/**
 * Pushes it along the road towards a spot beside it. `pace` is how fast it goes now, and what comes back how fast it goes
 * next: 0 at the end of the way.
 */
export const push = (c: CartData, to: Beside, pace: number, dt: number): number => {
  const left = Math.abs(to.s - c.s);
  const way = Math.sign(to.s - c.s) || 1;
  // Across the road only by and by.
  const aside = clamp((to.off - c.off) / Math.max(3, left), -0.35, 0.35);
  const wants = roadAt(c.s).heading + (way < 0 ? Math.PI : 0) + Math.atan(aside) * way;
  const turn = wrapAngle(wants - c.heading);
  const round = Math.abs(turn) > 0.35;
  const most = (round ? TURNS : STEERS) * dt;
  c.heading = wrapAngle(c.heading + clamp(turn, -most, most));
  const next = round ? 0 : approach(pace, Math.min(PUSHES, 0.12 + left * 0.6), GETS * dt);
  const step = Math.min(left, next * dt);
  c.s += way * step;
  c.off += clamp(to.off - c.off, -step * 0.35, step * 0.35);
  c.rolled += step;
  return next;
};
/** Seconds that takes for so many metres. */
export const pushing = (metres: number): number => metres / PUSHES + 4;
/** It is where it should be. */
export const there = (c: Readonly<CartData>, to: Beside): boolean => Math.abs(to.s - c.s) < 0.02;

/** A helicopter stands in its way, or in that of whoever pushes it. */
export const blocked = (world: World, c: Readonly<CartData>, to: Beside): boolean => {
  const way = Math.sign(to.s - c.s) || 1;
  const ahead = [1, 3, 5].map((far) => roadAt(c.s + way * far, c.off));
  for (const [, craft, body] of world.query(Craft, Body))
    if (Math.hypot(body.p.x - ahead[0]!.x, body.p.z - ahead[0]!.z) < 30)
      for (const w of hullOf(world, craft, body)) if (ahead.some((p) => gapTo(w, p) < KEEPS)) return true;
  return false;
};

/** What people walk round, while it stands. */
export const cartWall = (c: Readonly<CartData>): Wall => {
  const at = cartAt(c);
  return { ...fromSite(at, 0, -0.5), heading: at.heading, wide: 1.1, long: 4 };
};
/** And what a helicopter hits. */
export const cartSolid = (world: World, c: Readonly<CartData>): Standing => {
  const at = cartAt(c);
  const y = world.use(Ground).height(at.x, at.z, at.y ?? undefined);
  return {
    key: `lineside-cart ${c.s.toFixed(1)} ${c.off.toFixed(1)}`,
    kind: 'prop',
    shapes: ({ ColliderDesc }) => [
      ColliderDesc.cuboid(0.55, 0.45, 1)
        .setTranslation(at.x, y + 0.6, at.z)
        .setRotation(headingToQuat(at.heading)),
    ],
  };
};
