import { wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Hold, leftIn, takeOut, type Crate } from '#features/cargo/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { Craft, playerCraft } from '#features/flight/api.ts';
import { workingOn } from '#features/jobs/api.ts';
import { doorIn, HURRY, WALK, type Door, type PersonData, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { closest, goalOf, overhead, type Goal } from '#features/places/api.ts';
import { SOUP, type Camp, type Does, type LinesideData } from './api.ts';
import { inCamp } from './camp.ts';
import { besideCart } from './cart.ts';
import { roadAt } from './road.ts';
import { isDone, shareOf } from './steps.ts';
import { faces, far, ready, send, type Spot } from './walks.ts';

/** The job, and where it ends. */
export const SUPPER = 'lineside.supper';
export const CAMP = 'lineside-camp';
/** Box, hay, pot and soup, kg. */
export const WEIGHS = 22;

/** Between the blades of a helicopter that stands in the middle and the man with the lantern there is so much room, m. */
const STANDS = 9.8;
/** The wire is at least so far behind him. */
const BEHIND = 2.2;
/** He keeps so far from the middle of one that comes down somewhere else, if it is that low already. */
const CLEARS = 8.6;
const LOW = 9;
/** With a pot in his arms he walks more slowly. */
const CARRIES = WALK * 0.88;
/** Seconds a spoon takes, and before the first he has to sit down. */
const SPOON = 3.6;
const SITS = 3.5;
/** The lantern stays where it is until the helicopter has gone, metres. */
const GONE = 90;

/** In the axes of the camp: the box beside his stool, and where he kneels before it. */
export const BOX = { x: 1.6, z: -1.62 } as const;
const KNEELS = { x: 0.98, z: -1.7 } as const;

/** On which day that evening began. It is not over at midnight. */
export const evening = (world: World): number => Math.floor((hoursAt(world) - 12) / 24) + 1;
/** He knows whether there is any today. */
export const fedToday = (world: World, { fed }: LinesideData): boolean => fed?.day === evening(world);

/** It is aboard and on its way, or stands before him. */
export const coming = (world: World): boolean =>
  workingOn(SUPPER, 'fly')(world) || workingOn(SUPPER, 'unload')(world);

/** Where to come down with it. */
export const landing = (_: World, { camp, cart }: LinesideData): Pick<Goal, 'x' | 'z' | 'heading'> =>
  camp?.land ?? roadAt(cart?.s ?? 0);

/** Where he stands to show the way: straight before the nearest wire, looking at whoever comes. */
export const marshal = (world: World, land: Point & { readonly heading: number }): Required<Spot> => {
  const [wire] = overhead(world, land.x, land.z, 60);
  const at = wire && closest(wire, land.x, land.z);
  const turn = at ? Math.atan2(at.x - land.x, land.z - at.z) : land.heading - Math.PI / 2;
  const away = at ? Math.min(STANDS, at.away - BEHIND) : STANDS;
  return {
    x: land.x + Math.sin(turn) * away,
    z: land.z - Math.cos(turn) * away,
    heading: wrapAngle(turn + Math.PI),
  };
};
/** The same, but out of the way of one that comes down too close to him. */
const clearOf = (world: World, p: PersonData, at: Required<Spot>): Required<Spot> => {
  const craft = playerCraft(world);
  if (!craft || craft.craft.read.height > LOW) return at;
  const { x, z } = world.need(craft.entity, Body).p;
  if (far({ x, z }, at) > CLEARS) return at;
  const turn = Math.atan2(p.x - x, z - p.z);
  return { ...at, x: x + Math.sin(turn) * CLEARS, z: z - Math.cos(turn) * CLEARS };
};

const potIn = (world: World, door: Door): Crate | undefined =>
  world.get(door.entity, Hold)?.crates.find((c) => c.kind === SOUP);
const shut = (world: World): void => {
  for (const [, c] of world.query(Craft)) if (c.doors.lineside !== undefined) c.doors.lineside = 0;
};

/**
 * Where he puts it down to count: beside the lantern, which stands to the left of it then. `box` is where the pot stands,
 * and `x` and `z` where he kneels, with his back to the helicopter. Whoever watches stands on the other side, a little to
 * the left, and has all of that before them.
 */
interface Beside extends Required<Spot> {
  readonly box: Point;
  readonly watch: Point;
}
export const beside = (land: Point, lamp: Point): Beside => {
  const heading = Math.atan2(lamp.x - land.x, land.z - lamp.z);
  const at = { ...lamp, heading };
  return {
    ...fromSite(at, 0.62, 0.45),
    heading,
    box: fromSite(at, 0.62, -0.12),
    watch: fromSite(at, -1.5, -2.9),
  };
};

const lifts = (p: PersonData, high: number): void => {
  p.works ??= { does: 'lift', high, until: Infinity };
};

/** What he does from the moment he hears that there is soup until he sits before his fire again. */
export const SUPPING: readonly Does[] = [
  ...(['rises', 'signals', 'collects', 'counts', 'carries', 'serves', 'clears'] as const),
];
export const sup = (world: World, s: LinesideData, p: PersonData, camp: Camp): Does | undefined => {
  const cart = s.cart!;
  const goal = goalOf(world, CAMP);
  switch (s.does) {
    case 'rises':
      // His lantern hangs on the cart.
      if (!ready(world, s, p, besideCart(cart, camp), WALK * 1.15)) return undefined;
      lifts(p, 1.05);
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.beacon = true;
      return 'signals';

    case 'signals': {
      if (!coming(world)) return 'clears';
      const door = doorIn(world, goal, p);
      if (door && potIn(world, door)) {
        p.lamp ??= { x: p.x, z: p.z };
        return 'collects';
      }
      // You have changed your mind, and so he picks it up again.
      if (p.lamp) {
        if (!send(world, p, p.lamp, HURRY)) return undefined;
        p.lamp = null;
      }
      const craft = playerCraft(world);
      const you = craft && world.need(craft.entity, Body).p;
      const to = clearOf(world, p, marshal(world, goal));
      send(world, p, to, you && far(you, p) < 350 ? HURRY : WALK);
      return undefined;
    }

    case 'collects': {
      const door = doorIn(world, goal, p.lamp ?? p);
      const pot = door && potIn(world, door);
      if (!pot) {
        p.works = null;
        shut(world);
        return 'signals';
      }
      const { x, z, heading } = door.step;
      if (far(p, door.step) < 4) door.craft.doors.lineside = door.side;
      if (!ready(world, s, p, { x, z, heading }, HURRY)) return undefined;
      lifts(p, 1);
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.holds = { kind: SOUP, mass: pot.mass, fragile: 0, condition: pot.condition };
      takeOut(world, door.entity, pot.id, CAMP);
      return 'counts';
    }

    case 'counts': {
      const { x, z, heading, box } = beside(goal, p.lamp ?? p);
      if (p.holds) {
        if (!ready(world, s, p, { x, z, heading }, CARRIES) || !faces(p, heading)) {
          s.since = world.time;
          return undefined;
        }
        s.box = { ...box, heading, left: p.holds.condition, open: false };
        p.holds = null;
        shut(world);
      }
      lifts(p, 0.4);
      if (s.box) s.box.open = shareOf(world, s) > 0.3;
      if (!isDone(world, s)) return undefined;
      p.works = null;
      const spoons = leftIn(world, { kind: SOUP, condition: s.box?.left ?? 0 });
      s.fed = { day: evening(world), spoons };
      world.emit('lineside:supper', { spoons });
      return 'carries';
    }

    case 'carries': {
      if (s.box) {
        p.holds = { kind: SOUP, mass: WEIGHS, fragile: 0, condition: s.box.left };
        s.box = null;
      }
      const heading = wrapAngle(camp.heading + Math.PI / 2);
      if (!send(world, p, { ...inCamp(camp, KNEELS), heading }, CARRIES) || !faces(p, heading))
        return undefined;
      const left = p.holds?.condition ?? 0;
      p.holds = null;
      s.box = { ...inCamp(camp, BOX), heading: camp.heading, left, open: false };
      return 'serves';
    }

    case 'serves': {
      lifts(p, 0.4);
      if (s.box) s.box.open = shareOf(world, s) > 0.3;
      if (!isDone(world, s)) return undefined;
      p.works = null;
      const spoons = s.fed?.spoons ?? 0;
      if (spoons > 0) s.eats = world.time + SITS + spoons * SPOON;
      return 'settles';
    }

    case 'clears':
      shut(world);
      if (p.lamp) {
        if (!send(world, p, p.lamp, WALK)) return undefined;
        p.lamp = null;
      }
      if (!ready(world, s, p, besideCart(cart, camp))) return undefined;
      lifts(p, 1.05);
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.beacon = false;
      return 'settles';

    default:
      return undefined;
  }
};

/** On his stool with a bowl. True as long as there is something in it. */
export const eats = (world: World, s: LinesideData, p: PersonData): boolean => {
  if (s.eats === null) return false;
  if (world.time < s.eats) {
    if (world.time - s.since > SITS * 0.6) p.works ??= { does: 'sup', high: 1.15, until: s.eats };
    return true;
  }
  s.eats = null;
  p.works = null;
  if (s.box) s.box = { ...s.box, left: 0, open: false };
  world.emit('lineside:eaten', { spoons: s.fed?.spoons ?? 0 });
  return false;
};

/** Nobody needs the lantern any more who might fly into that wire. */
export const alone = (world: World, s: LinesideData): boolean => {
  const at = landing(world, s);
  return [...world.query(Craft, Body)].every(([, , b]) => far(b.p, at) > GONE);
};
