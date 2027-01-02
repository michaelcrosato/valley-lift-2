import { lerp, smoothstep, wrapAngle } from '#kernel/index.ts';
import type { Stop } from './cart.ts';

/**
 * How somebody gets a crate on or off the cart. They let go of the bar and walk round, move the crate, and walk back,
 * while the other one keeps the cart still.
 */

/** When they are there, and when they set out again: shares of the whole of it. */
const THERE = 0.27;
const BACK = 0.73;

/** Metres from the middle of somebody to the middle of the crate in their arms, and beside the cart to where they stand. */
const ARMS = 0.8;
const LOW = 0.62;
const HIGH = 0.8;
/** A crate further from the cart than that is out of reach from beside it. */
const REACH = 1.7;
/** Where they stand to shove one across, and how far they lean after it. */
const SHOVES = 0.86;
const AFTER = 0.7;

/** Half way round a corner of the cart, so that nobody walks through its wheels. */
const CORNER = { x: 0.92, z: 0.95 } as const;

/** 0 while they are on their way to it, 1 when the crate is where it goes. */
export const across = (shift: number): number => smoothstep(THERE, BACK, shift);

/** How much of the way from the bar to the crate they have walked, 0 to 1. */
export const stands = (shift: number): number =>
  smoothstep(0, THERE, shift) * (1 - smoothstep(BACK, 1, shift));

/** What is `right` of something and `back` behind it, turned by `turn`. */
const beside = (at: Stop, right: number, back: number, turn: number): Stop => {
  const s = Math.sin(at.heading);
  const c = Math.cos(at.heading);
  return {
    x: at.x + right * c - back * s,
    z: at.z + right * s + back * c,
    heading: wrapAngle(at.heading + turn),
  };
};

export interface Lift {
  readonly hands: Stop;
  readonly crate: Stop;
}

/**
 * Between the ground on the right of the cart and its deck. They stand between the two and turn round with the crate in
 * their arms, by the front of the cart. `on` is how far it is on, 0 to 1. Undefined if it stands too far away.
 */
export const byPile = (
  cart: Stop,
  spot: { readonly x: number; readonly z: number },
  on: number,
): Lift | undefined => {
  const s = Math.sin(cart.heading);
  const c = Math.cos(cart.heading);
  const right = (spot.x - cart.x) * c + (spot.z - cart.z) * s;
  const back = (spot.z - cart.z) * c - (spot.x - cart.x) * s;
  if (right < 1 || right > REACH) return undefined;
  const turned = Math.PI * smoothstep(0.12, 0.88, on);
  const hands = beside(cart, lerp(LOW, HIGH, on), lerp(back, 0, on), Math.PI / 2 - turned);
  const far = lerp(right - LOW, ARMS, on);
  const crate = {
    x: hands.x + far * Math.sin(hands.heading),
    z: hands.z - far * Math.cos(hands.heading),
    heading: wrapAngle(cart.heading - turned),
  };
  return { hands, crate };
};

/** How high above the ground the crate is on that way: up first, and set down at the end. */
export const lifted = (ground: number, deck: number, on: number): number =>
  lerp(ground, deck, smoothstep(0, 0.4, on)) +
  0.07 * smoothstep(0.02, 0.3, on) * (1 - smoothstep(0.8, 1, on));

/** Which side of the cart a craft is on, seen from the bar: -1 left, 1 right. */
export const sideOf = (cart: Stop, craft: { readonly x: number; readonly z: number }): -1 | 1 =>
  (craft.x - cart.x) * Math.cos(cart.heading) + (craft.z - cart.z) * Math.sin(cart.heading) < 0 ? -1 : 1;

/** Beside the cart, over from the craft, where they shove a crate in or take it as it comes out. */
export const byDoor = (cart: Stop, craft: { readonly x: number; readonly z: number }, on: number): Stop => {
  const side = sideOf(cart, craft);
  return beside(cart, -side * lerp(AFTER, SHOVES, on), 0, (side * Math.PI) / 2);
};

/** A crate that is shoved goes off fast and comes to rest by itself. */
export const slid = (on: number): number => on * on;

/** From the bar to where they stand, round the corner of the cart. */
export const round = (cart: Stop, bar: Stop, to: Stop, part: number): Stop => {
  const side = sideOf(cart, to);
  const by = beside(cart, side * CORNER.x, CORNER.z, 0);
  const s = 1 - part;
  return {
    x: s * s * bar.x + 2 * s * part * by.x + part * part * to.x,
    z: s * s * bar.z + 2 * s * part * by.z + part * part * to.z,
    heading: wrapAngle(bar.heading + wrapAngle(to.heading - bar.heading) * smoothstep(0.35, 1, part)),
  };
};
