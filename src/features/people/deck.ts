import {
  approach,
  lerp,
  quatToHeading,
  rotate3,
  smoothstep,
  TICK,
  unrotate3,
  vec3,
  wrapAngle,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import type { PersonData } from './api.ts';
import type { Point } from './route.ts';

/** A spot on boards that move, in the axes of what they belong to, and which way one looks there, clockwise from its bow. */
export interface DeckSpot extends Point {
  readonly turn: number;
}
/** Somebody stands on something that floats, and goes wherever that goes. */
export interface Deck {
  readonly on: Entity;
  /** Where on it, in its own axes, and how high above its keel the boards are. */
  x: number;
  y: number;
  z: number;
  turn: number;
  readonly floor: number;
  to: DeckSpot | null;
  /** They are on their way over its side, one way or the other, since then. */
  hop: {
    readonly from: Vec3;
    readonly to: Vec3;
    readonly turn: number;
    readonly since: number;
    /** How high they lift their feet. */
    readonly over: number;
    readonly off?: true;
  } | null;
}

/** Seconds for a big step over a side, for each metre of it and at least, and how high one lifts one's feet. */
const HOP = { metre: 0.55, least: 0.9, over: 0.28 } as const;
/** How fast one goes on wet boards, m/s, and turns, radians a second. */
const PACE = 0.85;
const TURNS = 3.2;

const from = (world: World, on: Entity, at: Readonly<Vec3>): Vec3 => {
  const { p, q } = world.need(on, Body);
  return unrotate3(vec3(), q, vec3(at.x - p.x, at.y - p.y, at.z - p.z));
};

/** They climb in from where they stand, over something so high. */
export const climbOn = (
  world: World,
  p: PersonData,
  on: Entity,
  to: DeckSpot,
  floor: number,
  over: number = HOP.over,
): void => {
  const at = from(world, on, { x: p.x, y: p.y ?? world.use(Ground).height(p.x, p.z), z: p.z });
  p.way = [];
  p.deck = {
    ...{ on, ...at, floor, to: null },
    turn: wrapAngle(p.heading - quatToHeading(world.need(on, Body).q)),
    hop: { from: at, to: vec3(to.x, floor, to.z), turn: to.turn, since: world.time, over },
  };
};
/** And out of it, onto dry land. */
export const climbOff = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading: number },
  over: number = HOP.over,
): void => {
  if (!p.deck) return;
  const { on, x, y, z } = p.deck;
  p.deck.hop = {
    from: vec3(x, y, z),
    to: from(world, on, { x: to.x, y: world.use(Ground).height(to.x, to.z), z: to.z }),
    turn: wrapAngle(to.heading - quatToHeading(world.need(on, Body).q)),
    since: world.time,
    over,
    off: true,
  };
  p.deck.to = null;
};
/** Sends them along its boards. True once they stand there and look where they should. */
export const paceTo = (p: PersonData, to: DeckSpot): boolean => {
  const { deck } = p;
  if (!deck || deck.hop) return false;
  deck.to = to;
  return Math.hypot(to.x - deck.x, to.z - deck.z) < 0.02 && Math.abs(wrapAngle(to.turn - deck.turn)) < 0.06;
};
/** They are on its boards, and not on their way over its side. */
export const standsOn = (p: PersonData, on: Entity): boolean => p.deck?.on === on && p.deck.hop === null;

const turnTo = (deck: Deck, to: number): void => {
  const by = wrapAngle(to - deck.turn);
  deck.turn = wrapAngle(deck.turn + Math.sign(by) * Math.min(Math.abs(by), TURNS * TICK));
};

/** One moment on a deck. `x0` and `z0` are so far behind them as their own feet have brought them, and no further. */
export const goAlong = (world: World, p: PersonData, deck: Deck): void => {
  const body = world.get(deck.on, Body);
  if (!body) {
    delete p.deck;
    return;
  }
  const [x0, z0] = [deck.x, deck.z];
  const { hop, to } = deck;
  if (hop) {
    const long = Math.hypot(hop.to.x - hop.from.x, hop.to.z - hop.from.z);
    const k = (world.time - hop.since) / Math.max(HOP.least, HOP.metre * long);
    const s = smoothstep(0, 1, k);
    deck.x = lerp(hop.from.x, hop.to.x, s);
    deck.z = lerp(hop.from.z, hop.to.z, s);
    deck.y = lerp(hop.from.y, hop.to.y, s) + hop.over * 4 * s * (1 - s);
    turnTo(deck, k < 0.5 ? Math.atan2(hop.to.x - hop.from.x, hop.from.z - hop.to.z) : hop.turn);
    if (k >= 1) {
      deck.hop = null;
      if (hop.off) {
        const at = rotate3(vec3(), body.q, vec3(deck.x, 0, deck.z));
        const [x, z] = [body.p.x + at.x, body.p.z + at.z];
        const heading = wrapAngle(quatToHeading(body.q) + hop.turn);
        Object.assign(p, { x, z, y: null, heading, x0: x, z0: z, way: [], face: heading });
        delete p.deck;
        return;
      }
    }
  } else if (to) {
    const [dx, dz] = [to.x - deck.x, to.z - deck.z];
    const far = Math.hypot(dx, dz);
    if (far > 0.01) {
      const step = Math.min(1, (PACE * TICK) / far);
      deck.x += dx * step;
      deck.z += dz * step;
    }
    // A step or two one takes sideways, or backwards.
    turnTo(deck, far > 1.2 ? Math.atan2(dx, -dz) : to.turn);
    deck.y = approach(deck.y, deck.floor, TICK);
  }
  const at = rotate3(vec3(), body.q, vec3(deck.x, deck.y, deck.z));
  const own = rotate3(vec3(), body.q, vec3(deck.x - x0, 0, deck.z - z0));
  p.x = body.p.x + at.x;
  p.y = body.p.y + at.y;
  p.z = body.p.z + at.z;
  p.x0 = p.x - own.x;
  p.z0 = p.z - own.z;
  p.heading = wrapAngle(quatToHeading(body.q) + deck.turn);
};
