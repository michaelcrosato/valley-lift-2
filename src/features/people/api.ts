import {
  defineComponent,
  defineRegistry,
  quatToHeading,
  wrapAngle,
  type Entity,
  type World,
} from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { AIRFRAMES, carry, Craft, type Cabin } from '#features/flight/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { PLACES, standAt, type Place } from '#features/places/api.ts';
import { route, type Point, type Wall } from './route.ts';

/** Where somebody lives. The spots are the ones the place has in its layout.json. */
export interface Lodging {
  readonly place: string;
  /** Where they stand when nothing is going on, and where they come to when they hear a helicopter. */
  readonly home: string;
  readonly meet?: string;
}

/** Somebody with a body. Whoever also speaks on the radio has the same id among the SPEAKERS. */
export interface Someone {
  /** Which model of assets/places/people.py, and how tall. 1 is 1.76 m. */
  readonly figure: string;
  readonly size?: number;
  readonly mass: number;
  /** How they stand about. */
  readonly manner?: 'hips' | 'folded';
  /** Where they are when the game begins. */
  readonly lives: Lodging;
}
export const PEOPLE = defineRegistry<Someone>('people');

export interface PersonData extends Omit<Someone, 'lives'> {
  readonly who: string;
  lives: Lodging;
  x: number;
  z: number;
  /** Compass radians. */
  heading: number;
  /** Where they were a tick ago, so the picture can blend between the two. */
  x0: number;
  z0: number;
  /** Corners still ahead on their way. The last is where they stop. */
  way: Point[];
  /** Which way they turn when they stand. */
  face: number | null;
  /** m/s. */
  pace: number;
  /** Who has asked them to do something. Nobody else gets them until they are let go. */
  busy: string | null;
  /** Hands on a bar in front of them. */
  push: boolean;
  /** What they were asked to do with a craft. */
  order: { readonly to: 'board'; readonly craft: Entity } | { readonly to: 'leave' } | null;
  /** The craft they are in. `inside` is 0 at the door and 1 in the seat, `side` the door they use: -1 left, 1 right. */
  aboard: { readonly craft: Entity; readonly seat: number; side: -1 | 1; inside: number } | null;
}
export const Person = defineComponent<PersonData>('people.person');

/** A stroll, and somebody who wants to get there. */
export const WALK = 1.4;
export const HURRY = 2.5;

export const findPerson = (world: World, who: string): PersonData | undefined => {
  for (const [, p] of world.query(Person)) if (p.who === who) return p;
  return undefined;
};

/** Asks for somebody's time. Nobody else gets them until they are let go. Undefined if they are busy or not there. */
export const engage = (world: World, who: string, by: string): PersonData | undefined => {
  const p = findPerson(world, who);
  if (!p || (p.busy !== null && p.busy !== by)) return undefined;
  if (p.busy === null) {
    p.busy = by;
    halt(p);
  }
  return p;
};

/** They go back to their own business. Somebody in a craft stays in it. */
export const letGo = (world: World, who: string, by: string): void => {
  const p = findPerson(world, who);
  if (p?.busy !== by) return;
  p.busy = null;
  p.push = false;
  p.order = null;
};

export const halt = (p: PersonData, face: number | null = null): void => {
  p.way = [];
  p.face = face;
};

/** Sends somebody somewhere on foot, round whatever is in the way. */
export const walkTo = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace = WALK,
): void => {
  p.way = route(p, to, walls(world, p));
  p.face = to.heading ?? null;
  p.pace = pace;
};

/** Tells somebody to get into a craft. They wait for it to stand still. */
export const board = (p: PersonData, craft: Entity): void => {
  p.order = { to: 'board', craft };
};
/** Tells somebody to get out as soon as the craft stands still. They stay by the door until they hear more. */
export const leave = (p: PersonData): void => {
  if (p.aboard) p.order = { to: 'leave' };
};
/** In the seat, not halfway through the door. */
export const seated = (p: PersonData, craft: Entity): boolean =>
  p.aboard?.craft === craft && p.aboard.inside >= 1;

/** Tells a craft how much the people in it weigh, and where they sit. */
export const weigh = (world: World, craft: Entity): void => {
  const c = world.get(craft, Craft);
  const cabin = c && world.define(AIRFRAMES, c.airframe).cabin;
  if (!c || !cabin) return;
  let kg = 0;
  let turn = 0;
  for (const [, p] of world.query(Person)) {
    if (p.aboard?.craft !== craft) continue;
    kg += p.mass;
    turn += p.mass * cabin.seats[p.aboard.seat]!.z;
  }
  carry(c, 'people', kg, kg > 0 ? turn / kg : 0);
};

/** Which door of a standing craft is nearer to a spot. */
export const nearSide = (body: Readonly<BodyData>, to: Point): -1 | 1 => {
  const h = quatToHeading(body.q);
  return (to.x - body.p.x) * Math.cos(h) + (to.z - body.p.z) * Math.sin(h) < 0 ? -1 : 1;
};

/** Where somebody stands to climb in, looking at the door. */
export const stepOf = (
  body: Readonly<BodyData>,
  cabin: Cabin,
  side: -1 | 1,
): { x: number; z: number; heading: number } => {
  const heading = quatToHeading(body.q);
  return {
    ...fromSite({ x: body.p.x, z: body.p.z, heading }, cabin.step.x * side, cabin.step.z),
    heading: wrapAngle(heading - (side * Math.PI) / 2),
  };
};

const fixed = new WeakMap<Place, readonly Wall[]>();

/** Everything somebody has to walk round: what stands in the places about, and the craft that stand or hover there. */
const walls = (world: World, p: Point): Wall[] => {
  const out: Wall[] = [];
  for (const place of world.content(PLACES).values()) {
    if (Math.hypot(place.x - p.x, place.z - p.z) > 200) continue;
    let own = fixed.get(place);
    if (!own) {
      own = (place.solids ?? []).map((b) => ({ ...standAt(place, b), wide: b.size[0], long: b.size[2] }));
      fixed.set(place, own);
    }
    out.push(...own);
  }
  for (const [, craft, body] of world.query(Craft, Body)) {
    if (Math.hypot(body.p.x - p.x, body.p.z - p.z) > 200 || craft.read.height > 12) continue;
    const at = { x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) };
    for (const k of world.define(AIRFRAMES, craft.airframe).keepOff)
      out.push({ ...fromSite(at, 0, k.z), heading: at.heading, wide: k.wide, long: k.long });
  }
  return out;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has got where they were going. */
    'people:arrived': { who: string };
    /** Somebody has sat down in a craft, or stands beside it again. */
    'people:boarded': { who: string; craft: Entity };
    'people:left': { who: string; craft: Entity; place: string | undefined };
  }
}
