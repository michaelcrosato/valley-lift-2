import {
  clamp,
  headingToQuat,
  mulQ,
  normQ,
  quat,
  quatToHeading,
  rotate3,
  set3,
  TICK,
  vec3,
  wrapAngle,
  type Entity,
  type Quat,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { nearestRiver } from '#world/river.ts';
import { Ground } from '#features/ground/api.ts';
import { addLoad, Afloat, eyeOf, free, LOADS, Slung, type SlungData } from '#features/hook/api.ts';
import { Person } from '#features/people/api.ts';
import { Body, centreOf, placeBody, push, turn, type BodyData } from '#features/physics/api.ts';
import { Ferry, type FerryData } from './api.ts';
import { FERRY, HULL } from './hull.ts';
import { ACROSS, beside, LEVEL, moored, own, ROPE, side, STONES, topOf, type Bank } from './water.ts';

/** The ferry herself: where she lies, and what holds her there or takes her over, other than water and a helicopter. */

export interface Boat {
  readonly entity: Entity;
  readonly slung: SlungData;
  readonly body: BodyData;
}
export const boatOf = (world: World): Boat | undefined => {
  const { hull } = world.state(Ferry);
  const slung = hull === null ? undefined : world.get(hull, Slung);
  const body = hull === null ? undefined : world.get(hull, Body);
  return hull !== null && slung && body ? { entity: hull, slung, body } : undefined;
};

/** Kilograms of rain in her after four years. */
const RAIN = 260;
/** How deep she lies with nobody in her. */
const DRAUGHT = 0.126;

/**
 * How she lies on uneven ground. Her flat bottom rests on the highest stones under it, tipped so that her middle is as low
 * as they let it. Set down like that, she does not drop into her place with a thud.
 */
const lying = (
  world: World,
  x: number,
  z: number,
  heading: number,
): { readonly y: number; readonly q: Quat } => {
  const ground = world.use(Ground);
  const level = headingToQuat(heading);
  const steps = [-1, -0.5, 0, 0.5, 1];
  const spots = steps.flatMap((i) =>
    steps.map((k) => {
      const [aside, along] = [(i * 0.96 * HULL.wide) / 2, k * HULL.flat];
      const on = rotate3(vec3(), level, vec3(aside, 0, along));
      return { aside, along, high: ground.height(x + on.x, z + on.z) };
    }),
  );
  /** How high her middle is if she is tipped by that much, in metres for each metre aside and along. */
  const over = (aside: number, along: number): number =>
    Math.max(...spots.map((on) => on.high - aside * on.aside - along * on.along));
  let best = { aside: 0, along: 0, y: over(0, 0) };
  for (let step = 0.08; step > 0.0005;) {
    const tries = [-step, 0, step].flatMap((i) =>
      [-step, 0, step].map((k) => {
        const [aside, along] = [best.aside + i, best.along + k];
        return { aside, along, y: over(aside, along) };
      }),
    );
    const next = tries.reduce((a, b) => (b.y < a.y ? b : a));
    if (next.y < best.y) best = next;
    else step /= 2;
  }
  return {
    y: best.y + 0.003,
    q: mulQ(level, normQ(quat(-best.along / 2, 0, best.aside / 2, 1))),
  };
};

/** Puts her back where she was: on the stones, or at a bank. Makes her first if there is none. */
export const put = (world: World, at: 'stones' | Bank): Boat => {
  const s = world.state(Ferry);
  const { x, z } = at === 'stones' ? STONES : moored(at);
  const heading = at === 'stones' ? STONES.heading : ACROSS;
  const { y, q } =
    at === 'stones' ? lying(world, x, z, heading) : { y: LEVEL - DRAUGHT, q: headingToQuat(heading) };
  const old = boatOf(world);
  if (old) {
    free(world, old.entity, 'hand');
    old.slung.held = false;
  } else s.hull = addLoad(world, FERRY, vec3(x, y, z), heading);
  const e = s.hull!;
  placeBody(world.need(e, Body), vec3(x, y, z), q);
  const wet = world.get(e, Afloat) ?? world.add(e, Afloat, { aboard: 0, deep: 0, ahead: 0, aside: 0 });
  Object.assign(wet, { aboard: at === 'stones' ? RAIN : 0, deep: 0, ahead: 0, aside: 0 });
  Object.assign(s, { at, stone: null, loose: 0, still: 0, on: 0, calls: {}, thrown: null });
  s.pulled = at === 'stones' ? null : { to: at, how: 'moored' };
  return boatOf(world)!;
};

/** Up the river, as she comes, and across it, as she belongs. */
const headingFor = (how: 'beside' | 'moored'): number =>
  how === 'beside' ? wrapAngle(ACROSS + Math.PI / 2) : ACROSS;
/** How fast somebody hauls her, m/s, how soon, and how fast she comes round. Against the river the rope holds her. */
const HAULS = { pace: 0.78, soon: 0.4, holds: 3.2, round: 0.3, turns: 0.9 } as const;
/** She comes round out on the river, where there is room, this far from the middle of it. */
const ROOM = 12;
/** So close is there. */
const THERE = { z: 0.35, x: 0.6, turn: 0.12 } as const;

/** What is missing until she is where they haul her, in the axes of the crossing. */
const missing = (
  b: BodyData,
  { to, how }: NonNullable<FerryData['pulled']>,
): { x: number; z: number; turn: number } => {
  const at = own(b.p);
  const goal = own(how === 'beside' ? beside(to) : moored(to));
  const turn = wrapAngle(headingFor(how) - quatToHeading(b.q));
  const round = Math.abs(turn) > 0.3 && how === 'moored';
  return { x: goal.x - at.x, z: (round ? side(to) * ROOM : goal.z) - at.z, turn };
};
/** She is there. */
export const isThere = (world: World, { body: b }: Boat): boolean => {
  const { pulled } = world.state(Ferry);
  if (!pulled) return false;
  const m = missing(b, pulled);
  return Math.abs(m.z) < THERE.z && Math.abs(m.x) < THERE.x && Math.abs(m.turn) < THERE.turn;
};

const f = vec3();
const at = vec3();
const haul = (b: BodyData, pulled: NonNullable<FerryData['pulled']>): void => {
  const m = missing(b, pulled);
  // Velocity in the axes of the crossing: across along z, and up the river along x.
  const [c, s] = [Math.cos(ACROSS), Math.sin(ACROSS)];
  const v = { x: b.v.x * c + b.v.z * s, z: -b.v.x * s + b.v.z * c };
  const want = {
    x: clamp(m.x * 0.9, -0.8, 0.8),
    z: clamp(m.z * 0.7, -HAULS.pace, HAULS.pace),
    w: clamp(m.turn * 0.8, -HAULS.round, HAULS.round),
  };
  const [ax, az] = [
    clamp((want.x - v.x) / TICK, -HAULS.holds, HAULS.holds),
    clamp((want.z - v.z) / TICK, -HAULS.soon, HAULS.soon),
  ];
  push(b, set3(f, (ax * c - az * s) * b.mass, 0, (ax * s + az * c) * b.mass), centreOf(at, b));
  turn(b, set3(f, 0, clamp((-want.w - b.w.y) / TICK, -HAULS.turns, HAULS.turns) * b.inertia.y, 0));
};

/** How long the line of the stone is, and the pull of a line for each metre that it is too short, N, and for each m/s. */
const LINE = 6;
const GIVES = { metre: 900, speed: 1400, most: 7000 } as const;
/** A line from there to a spot on her that lets her go so far. */
const tether = (b: BodyData, from: Readonly<Pick<Vec3, 'x' | 'z'>>, on: Vec3, long: number): void => {
  const [dx, dz] = [from.x - on.x, from.z - on.z];
  const far = Math.hypot(dx, dz);
  if (far <= long) return;
  const away = -(b.v.x * dx + b.v.z * dz) / far;
  const pull = clamp((far - long) * GIVES.metre + away * GIVES.speed, 0, GIVES.most);
  push(b, set3(f, (dx / far) * pull, 0, (dz / far) * pull), on);
};

/** How well she lies on the stones as long as nobody pulls at her, m/s², and for each metre that she is off her place. */
const LIES = { most: 3, back: 60, near: 1 } as const;

/** What pulls at her besides water and a helicopter, and who stands in her. Every tick. */
export const hold = (world: World): void => {
  const boat = boatOf(world);
  if (!boat) return;
  const { entity, body: b } = boat;
  const s = world.state(Ferry);
  for (const [, p] of world.query(Person))
    if (p.deck?.on === entity)
      push(b, set3(f, 0, -9.81 * (p.mass + (p.holds?.mass ?? 0)), 0), set3(at, p.x, b.p.y, p.z));
  if (s.pulled) {
    haul(b, s.pulled);
    return;
  }
  if (s.at === 'stones' && boat.slung.craft === null) {
    // Round stones let her slip a hair's breadth at a time, and she has four years for it.
    const keeps = (from: number, v: number): number => {
      const off = Math.abs(from) < LIES.near ? from : 0;
      return clamp(off * LIES.back - v / TICK, -LIES.most, LIES.most) * b.mass;
    };
    push(b, set3(f, keeps(STONES.x - b.p.x, b.v.x), 0, keeps(STONES.z - b.p.z, b.v.z)), centreOf(at, b));
  }
  if (s.stone) tether(b, s.stone, eyeOf(at, world.define(LOADS, FERRY), b), LINE);
  if (s.ends.teasel !== null) tether(b, topOf(world, 'teasel'), centreOf(at, b), ROPE);
};

/** Seconds nobody has hold of her before the stone goes over the side. */
const DROPS = 2.5;
/** Off the stones is so many metres from where she lay, with so much water under her. */
const OFF = { far: 4, deep: 0.09 } as const;

/** Whether she is off the stones, and whether anybody has hold of her. Ten times a second. */
export const watchHer = (world: World, seconds: number): void => {
  const boat = boatOf(world);
  const s = world.state(Ferry);
  if (!boat) return;
  const { entity, slung, body: b } = boat;
  if (s.at === 'stones') {
    const { deep } = world.need(entity, Afloat);
    if (deep < OFF.deep || Math.hypot(b.p.x - STONES.x, b.p.z - STONES.z) < OFF.far) return;
    s.at = 'river';
    world.emit('ferry:afloat', { hull: entity });
  }
  if (s.at !== 'river' || s.pulled || slung.craft !== null) {
    s.loose = 0;
    s.stone = null;
    return;
  }
  s.loose += seconds;
  if (s.stone || s.loose < DROPS) return;
  const bow = eyeOf(at, world.define(LOADS, FERRY), b);
  const { dx, dz } = nearestRiver(bow.x, bow.z).sample;
  s.stone = { x: bow.x - dx * (LINE - 1), z: bow.z - dz * (LINE - 1) };
  world.emit('ferry:stone', { hull: entity });
};
