import { quatToHeading, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { baked, givesAway, queues } from '#features/bakery/api.ts';
import { cartAt } from '#features/cargo/api.ts';
import { hoursAt, isDark } from '#features/clock/api.ts';
import { AIRFRAMES, Craft, playerCraft } from '#features/flight/api.ts';
import { idle, Jobs, quiet } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import {
  asleep,
  doorIn,
  engage,
  findPerson,
  freeAt,
  halt,
  HURRY,
  letGo,
  WALK,
  walkTo,
  wave,
  type Door,
  type Errand,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, playerAt, standAt, type Place } from '#features/places/api.ts';
import { waiting, type LoafData } from './api.ts';

/** What Tilda does with it in Sorrel, and Dagny at home. */

export const TOWN = 'sorrel';
/** Who brings it, and who it is for. */
export const GIVER = 'tilda';
export const TAKER = 'dagny';
export const BY = 'loaf';
const LOAF = 'loaf';

/** One is given away at most so often, hours, and not when it came out of the oven longer ago than this. */
const BETWEEN = 12;
const FRESH = 3;
/** She sees to it once you are as near as the first, metres, and gives up when you are as far off as the second. */
const NEARS = 900;
const LEAVES = 1250;
/** She stands there with it for so many seconds if you do not land, and tries again so many hours later. */
const WAITS = 50;
const AGAIN = 0.5;
/** Seconds it takes to reach in through the door, and how high the seat is. */
const REACHES = 1.5;
const SEAT = 1.27;
/** Then they step back to here, in the axes of the craft, and look at the pilot for so many seconds. */
const BACK = { x: 4.9, z: -2.5 };
const WAVES = 5;
const THANKS = 6.5;
/** From so near they open the door, metres, and so many seconds after they were done it shuts behind them. */
const OPENS = 4;
const SHUTS = 1.1;
/** As far as this from the pad she is at home, metres. */
const CAMP = 80;
/** A loaf lasts so many hours. */
export const LASTS = 10;
/** Where she stands to put something on her table: on the map, so far before her and so far up, metres. */
export const TABLE = 'table';
export const BOARD = { ahead: 0.72, up: 0.787 } as const;

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const loaf = (): PersonData['holds'] => ({ kind: LOAF, mass: 2, fragile: 0, condition: 1 });

/** Sends them there, and says whether they stand there and look the right way. */
const there = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading: number },
  pace: number,
): boolean => {
  if (p.way.length === 0 && far(p, to) < 0.25) {
    halt(p, to.heading);
    return Math.abs(wrapAngle(to.heading - p.heading)) < 0.1;
  }
  if (far(p.way.at(-1) ?? p, to) > 0.12) walkTo(world, p, { x: to.x, z: to.z }, pace);
  return false;
};

/**
 * The door of your helicopter they go to: the one beside the empty seat. If the cart is at work there, they reach in from
 * the other side.
 */
const doorOf = (world: World, s: LoafData, id: string, place: Place): Door | undefined => {
  const you = playerCraft(world);
  if (!you) return undefined;
  const { p, q } = world.need(you.entity, Body);
  const { round, u, task } = cartAt(world, id);
  s.side = round && (task || u > 0) && round.side < 0 ? 1 : -1;
  return doorIn(world, place, fromSite({ x: p.x, z: p.z, heading: quatToHeading(q) }, s.side * 6, -1.3));
};

/** Stands at the door and reaches in. True in the moment in which the loaf changes hands. */
const reach = (world: World, s: LoafData, p: PersonData, door: Door): boolean => {
  if (far(p, door.step) < OPENS) {
    door.craft.doors.loaf = door.side;
    s.shuts = world.time + SHUTS;
  }
  if (!there(world, p, door.step, HURRY)) {
    p.works = null;
    return false;
  }
  p.works ??= { does: 'lift', high: SEAT, until: world.time + REACHES };
  if (world.time < p.works.until) return false;
  p.works = null;
  return true;
};

/** Whoever it is for is where you would take it, and not out somewhere. */
const isHome = (world: World): boolean => {
  const p = findPerson(world, TAKER);
  return p?.aboard === null && far(p, world.define(PLACES, HOME)) < CAMP;
};
/** There is fresh bread, she has not had any for a while, and you will go home from here. */
export const wanted = (world: World, s: LoafData): boolean =>
  s.at === 'none' &&
  isHome(world) &&
  onNet(TOWN)(world) &&
  baked(world) < FRESH &&
  hoursAt(world) - s.last > BETWEEN &&
  !isDark(world) &&
  (idle(world) || world.state(Jobs).active?.to === TOWN);

/** How far your helicopter is from Sorrel, if it still flies. */
const away = (world: World): number => {
  const you = playerCraft(world);
  if (!you || you.craft.wrecked) return Infinity;
  return far(world.need(you.entity, Body).p, world.define(PLACES, TOWN));
};

/** Whoever is about to fly off should know that somebody is running. */
const calls = (world: World): void => {
  const you = playerAt(world);
  if (you?.place === TOWN && you.craft.read.landed) world.emit('loaf:comes', { who: GIVER });
};

/** Over the counter comes a loaf for her, and she knows somebody who should have it. */
export const passOn = (world: World, s: LoafData): void => {
  if (!wanted(world, s) || away(world) > NEARS) return;
  const p = engage(world, GIVER, BY);
  if (!p) return;
  givesAway(world, GIVER);
  p.holds = loaf();
  s.at = 'comes';
  s.waits = 0;
  calls(world);
};

const spot = (place: Place, name: string): Errand => standAt(place, place.spots![name]!);

/** They step back from the door and look at the pilot, for as long as the machine stands still. */
const beside = (world: World, s: LoafData, p: PersonData): 'goes' | 'stands' | 'over' => {
  const craft = s.craft === null ? undefined : world.get(s.craft, Craft);
  if (!craft?.read.landed || world.time > s.stays) {
    s.stays = 0;
    return 'over';
  }
  const { p: at, q } = world.need(s.craft!, Body);
  const body = { x: at.x, z: at.z, heading: quatToHeading(q) };
  const back = fromSite(body, BACK.x * s.side, BACK.z);
  const { x, z } = freeAt(world, back, 0.4, [p.who]) ? back : p;
  const pilot = world.define(AIRFRAMES, craft.airframe).cabin?.pilot;
  const you = pilot ? fromSite(body, pilot.x, pilot.z) : body;
  return there(world, p, { x, z, heading: Math.atan2(you.x - x, z - you.z) }, WALK) ? 'stands' : 'goes';
};

/** In Sorrel: she gets it, waits for you with it, and puts it on the seat beside you. */
export const give = (world: World, s: LoafData): void => {
  if (s.at === 'none') {
    // If she stands in line she gets it over the counter.
    if (!wanted(world, s) || away(world) > NEARS || queues(world, GIVER)) return;
    if (asleep(world, GIVER) || !engage(world, GIVER, BY)) return;
    s.at = 'comes';
    s.waits = 0;
  }
  const p = findPerson(world, GIVER);
  if (s.at === 'aboard' && p?.busy === BY) {
    const now = beside(world, s, p);
    if (now === 'over') letGo(world, GIVER, BY);
    else if (now === 'stands' && p.waves < world.time) wave(world, GIVER, s.stays - world.time);
  }
  if (s.at !== 'comes') return;
  if (p?.busy !== BY) {
    s.at = 'none';
    return;
  }
  const place = world.define(PLACES, TOWN);
  const door = doorOf(world, s, TOWN, place);
  if (door) s.waits = 0;
  const left = away(world) > LEAVES;
  if (left || waiting(WAITS)(world)) {
    // Then it is hers.
    const has = p.holds;
    letGo(world, GIVER, BY);
    p.holds = has && { ...has, own: true };
    s.at = 'none';
    if (!left) s.last = hoursAt(world) - BETWEEN + AGAIN;
    else if (has) world.emit('loaf:missed', { who: GIVER });
    return;
  }
  if (!p.holds) {
    if (!there(world, p, spot(place, 'shop-in'), HURRY)) return;
    p.holds = loaf();
    calls(world);
    return;
  }
  if (!door) {
    p.works = null;
    const { x, z } = spot(place, 'pad-back');
    const c = world.need(playerCraft(world)!.entity, Body).p;
    there(world, p, { x, z, heading: Math.atan2(c.x - x, z - c.z) }, HURRY);
    if (s.waits === 0 && far(p, { x, z }) < 0.3) s.waits = world.time;
    return;
  }
  if (!reach(world, s, p, door)) return;
  p.holds = null;
  s.at = 'aboard';
  s.craft = door.entity;
  s.since = s.last = hoursAt(world);
  s.stays = world.time + WAVES;
  world.emit('loaf:given', { craft: door.entity });
};

/** At home: she comes for it, has a look at how warm it is, and puts it on her table. */
export const take = (world: World, s: LoafData): void => {
  const p = findPerson(world, TAKER);
  const camp = world.define(PLACES, HOME);
  if (s.at === 'aboard') {
    const craft = s.craft === null ? undefined : world.get(s.craft, Craft);
    if (!craft || craft.wrecked) {
      if (s.craft !== null) world.emit('loaf:lost', { craft: s.craft });
      for (const who of [GIVER, TAKER]) letGo(world, who, BY);
      s.at = 'none';
      s.craft = null;
      return;
    }
    const door = doorOf(world, s, HOME, camp);
    if (door?.entity !== s.craft || !p || asleep(world, TAKER)) {
      letGo(world, TAKER, BY);
      return;
    }
    if (p.busy !== BY) {
      if (!engage(world, TAKER, BY)) return;
      // Whatever else there is can wait until she has had a look at it.
      quiet(world, 16);
    }
    if (!reach(world, s, p, door)) return;
    p.holds = loaf();
    s.at = 'taken';
    s.stays = world.time + THANKS;
    s.old = hoursAt(world) - s.since;
    quiet(world, THANKS + 3);
    world.emit('loaf:taken', { hours: s.old });
  } else if (s.at === 'taken') {
    if (p?.busy !== BY) {
      s.at = 'table';
      return;
    }
    if (s.stays > 0 && beside(world, s, p) !== 'over') return;
    // Nobody dawdles beside a helicopter that takes off.
    const pace = playerCraft(world)?.craft.read.landed ? WALK : HURRY;
    if (!there(world, p, spot(camp, TABLE), pace)) return;
    p.works ??= { does: 'lift', high: BOARD.up + 0.05, until: world.time + 1 };
    if (world.time < p.works.until) return;
    p.works = null;
    p.holds = null;
    s.at = 'table';
    s.craft = null;
    s.last = hoursAt(world);
    letGo(world, TAKER, BY);
    world.emit('loaf:set', { hours: s.old });
  } else if (s.at === 'table' && hoursAt(world) - s.last > LASTS) s.at = 'none';
};

/** The door shuts behind them. */
export const shut = (world: World, s: LoafData): void => {
  if (s.shuts === 0 || world.time < s.shuts) return;
  s.shuts = 0;
  for (const [, craft] of world.query(Craft)) if (craft.doors.loaf) craft.doors.loaf = 0;
};

/** Hours went by at once. Whoever had it in their hands has put it down somewhere since. */
export const catchUp = (world: World, s: LoafData): void => {
  s.stays = 0;
  for (const who of [GIVER, TAKER]) {
    const p = findPerson(world, who);
    if (p?.busy !== BY) continue;
    p.holds = null;
    letGo(world, who, BY);
  }
  if (s.at === 'comes') s.at = 'none';
  else if (s.at === 'taken') s.at = 'table';
};
