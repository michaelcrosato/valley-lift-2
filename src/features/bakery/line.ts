import type { World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import {
  braves,
  engage,
  findPerson,
  habit,
  homeOf,
  letGo,
  locals,
  type Errand,
  type PersonData,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { Bakery, type BakeryData } from './api.ts';
import { sells } from './oven.ts';
import {
  BAKER,
  baking,
  COUNTER,
  far,
  FIRST,
  isAt,
  LOAF,
  SELLER,
  SELLS_AT,
  spot,
  TOWN,
  wants,
} from './town.ts';

const BY = 'bakery';

/** Metres from one to the next in line. */
const APART = 0.92;
/** Seconds of talk at the counter, and of handing over a loaf. She asks everybody how they are, and wants to know. */
export const TALKS = [15, 24] as const;
const TAKES = 1.7;
const HASTE = 3;
/** Hours before the shutters open at which the first come, and over which the others do. */
const EARLY = 0.32;
const OVER = 0.5;

const loaf = (): PersonData['holds'] => ({ kind: LOAF, mass: 2, fragile: 0, condition: 1, own: true });

/** You have landed there, or are about to. */
const lands = (world: World): boolean => {
  const you = playerCraft(world);
  return you !== undefined && far(world.need(you.entity, Body).p, spot(world, COUNTER)) < 150;
};

/** Where the i-th in line stands. They do not stand like soldiers. */
export const placeIn = (world: World, i: number): Errand => {
  if (i === 0) return spot(world, COUNTER);
  const at = spot(world, 'queue');
  const off = 0.13 * Math.sin(i * 2.4 + 0.6);
  return { ...fromSite(at, off, (i - 1) * APART), heading: at.heading + 0.22 * Math.sin(i * 1.7) };
};

/** When somebody comes for bread, in hours. Those who have gone without do not wait until it is baked. */
export const comes = (s: BakeryData, who: string): number => {
  const late = who === FIRST ? 0 : 0.1 + 0.9 * habit(who);
  if (s.news !== null) return s.news + 0.02 + 0.14 * late;
  return s.batch ? sells(s.batch.lit).from - EARLY + OVER * late : Infinity;
};

/** Everybody who lives there buys bread, except for the two who are at it already. */
const buyers = (world: World): PersonData[] =>
  locals(world, TOWN).filter(({ who }) => who !== BAKER && who !== SELLER);

/** The same, in the order in which they come. */
export const byTurns = (world: World): PersonData[] => {
  const s = world.state(Bakery);
  return s.batch ? buyers(world).sort((a, b) => comes(s, a.who) - comes(s, b.who)) : [];
};

/** Nothing else is asked of them. If they are still in bed, they get up for it. */
export const free = (world: World, p: PersonData): boolean =>
  p.busy === null &&
  p.aboard === null &&
  far(p, spot(world, COUNTER)) < 200 &&
  braves(world, p, spot(world, COUNTER));

/** There is, or will be, bread to wait for. */
const worth = (world: World, s: BakeryData): boolean => {
  if (s.loaves > 0) return s.loaves > s.line.length;
  if (s.news !== null) return baking(s) || wants(world, s);
  return s.batch !== null && baking(s) && hoursAt(world) > sells(s.batch.lit).from - EARLY;
};

/** Who joins, and who has something else to do. */
export const lineUp = (world: World, s: BakeryData): void => {
  const waits = worth(world, s);
  s.line = s.line.filter((who, i) => {
    const p = findPerson(world, who);
    const stays = p !== undefined && (free(world, p) || p.busy === BY) && (waits || i < s.loaves);
    if (!stays && i === 0) s.deal = 'waits';
    return stays;
  });
  if (!waits) return;
  const now = hoursAt(world);
  for (const p of byTurns(world))
    if (!s.line.includes(p.who) && !s.had.includes(p.who) && now >= comes(s, p.who))
      if (free(world, p) && p.holds === null) s.line.push(p.who);
};

/** Whose turn it is: a word or two, and a loaf across the counter. */
export const serve = (world: World, s: BakeryData): void => {
  const who = s.line[0];
  const p = who === undefined ? undefined : findPerson(world, who);
  const she = findPerson(world, SELLER);
  const both = p && she && s.open && isAt(world, p, COUNTER) && isAt(world, she, SELLS_AT);
  if (!both) {
    if (s.deal !== 'waits') stop(world, s);
    return;
  }
  const gone = world.time - s.since;
  if (s.deal === 'waits') {
    s.deal = 'talks';
    s.since = world.time;
  } else if (s.deal === 'talks') {
    // Whoever hears a helicopter and is eleven has no time for that.
    const long = p.who === FIRST && lands(world) ? HASTE : TALKS[0] + (TALKS[1] - TALKS[0]) * habit(p.who);
    p.looks = SELLER;
    she.looks = p.who;
    // She does most of it.
    const hers = Math.sin(gone * 0.9 + 1) > -0.35;
    (hers ? she : p).chats = world.time + 0.6;
    if (gone < long || !engage(world, p.who, BY) || !engage(world, SELLER, BY)) return;
    s.deal = 'takes';
    s.since = world.time;
    p.works = { does: 'lift', high: 1.08, until: world.time + TAKES };
    she.works = { does: 'lift', high: 1.08, until: world.time + TAKES };
    she.holds = loaf();
  } else if (gone > TAKES) {
    stop(world, s);
    s.line.shift();
    s.had.push(p.who);
    s.loaves--;
    p.holds = loaf();
    world.emit('bakery:sold', { who: p.who, left: s.loaves });
  } else if (gone > TAKES * 0.55 && she.holds) {
    she.holds = null;
    p.holds = loaf();
  }
};

const stop = (world: World, s: BakeryData): void => {
  s.deal = 'waits';
  for (const who of [SELLER, s.line[0]]) {
    const p = who === undefined ? undefined : findPerson(world, who);
    if (!p) continue;
    // Nobody has paid for it yet.
    if (p.holds?.kind === LOAF) p.holds = null;
    if (p.busy === BY) letGo(world, p.who, BY);
    else if (p.busy === null) p.looks = null;
  }
};

/** Whoever has a loaf of their own takes it home and puts it on the table. */
export const takeHome = (world: World, s: BakeryData): void => {
  for (const p of locals(world, TOWN)) {
    if (p.holds?.kind !== LOAF || !p.holds.own || s.deal === 'takes') continue;
    const home = homeOf(world, p, 'bed');
    if (!home || (p.way.length === 0 && far(p, home) < 0.3)) p.holds = null;
  }
};

/** What the bakery has people do who are not asked for anything else. */
export const errand = (world: World, s: BakeryData, p: PersonData): Errand | undefined => {
  if (!('place' in p.lives) || p.lives.place !== TOWN) return undefined;
  if (p.holds?.kind === LOAF) {
    const home = homeOf(world, p, 'bed');
    return home && { x: home.x, z: home.z, heading: home.heading, stays: true };
  }
  const i = s.line.indexOf(p.who);
  return i < 0 ? undefined : { ...placeIn(world, i), stays: true, wakes: true };
};
