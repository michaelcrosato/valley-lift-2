import { hash2, quatToHeading, wrapAngle, type Entity, type World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { cartAt, depot, Hold, type Crate } from '#features/cargo/api.ts';
import { between, hoursAt, rushing } from '#features/clock/api.ts';
import { AIRFRAMES, type CraftData } from '#features/flight/api.ts';
import { Coats, COATS, type Coat } from '#features/heron/api.ts';
import { Jobs, quiet } from '#features/jobs/api.ts';
import { FINE, Mend } from '#features/mend/api.ts';
import { HOME } from '#features/outfit/api.ts';
import {
  asleep,
  BRUSH,
  engage,
  findPerson,
  halt,
  letGo,
  pathOn,
  WALK,
  wayTo,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { Painted, type Painting } from './api.ts';
import { colourOf, paintIn } from './dyes.ts';
import { CLEAR, LONG, standFor, type Side, type Stand } from './hull.ts';

const BY = 'paint';
/** She has painted a barn. */
export const SHE = 'dagny';
/** Hours of the clock that one side of a helicopter takes her. */
const SIDE = 1.2;
/** How much of a tub goes round all of it. */
const NEEDS = 0.88;
/** What nobody would dip a brush into, 0 to 1. */
export const EMPTY = 0.015;
/** A side with no more missing than that is done. */
const WHOLE = 0.999;
/** Nobody paints in the rain, in the small hours, or under a rotor that turns faster than this, radians a second. */
const DRY = 0.1;
const HOURS = between(5, 23);
const SLOW = 1;
/** Seconds a helicopter has stood there first. Whatever is on board comes before its skin. */
const WAITS = 12;
/** Seconds for which nobody rings up with a job, so that one sees something of it. */
const PEACE = 100;
/** More hours than that do not go by between one look at her and the next, unless all of them do. */
const LEAP = 0.05;
/** m/s, from one step to the next. */
const SHUFFLES = 0.7;

const sides: readonly Side[] = ['left', 'right'];

/** Nobody comes to you with a job for so many seconds at least. */
export const holdOff = (world: World, seconds: number): void => {
  if (world.state(Jobs).quietUntil < world.time + seconds) quiet(world, seconds);
};

/** A tub with something in it that stands in the camp. */
export const tubIn = (world: World, place: string): Crate | undefined =>
  depot(world, place).find((c) => paintIn(c.kind) !== undefined && c.condition > EMPTY);

/** How much of one of them shows under those that came after it. */
const shows = (list: readonly Coat[], i: number): number =>
  sides.reduce(
    (n, side) => n + Math.max(0, list[i]![side] - Math.max(0, ...list.slice(i + 1).map((c) => c[side]))),
    0,
  );
/** The coat this paint goes on with, or a new one over all the others. */
const coatFor = (world: World, craft: Entity, colour: string): Coat => {
  const coats = world.get(craft, Coats) ?? world.add(craft, Coats, { list: [] });
  const top = coats.list.at(-1);
  if (top?.colour === colour && Math.min(top.left, top.right) < WHOLE) return top;
  // What nobody sees any more is not there. If there are still too many, the one goes that one sees least of.
  coats.list = coats.list.filter((_, i) => shows(coats.list, i) > 0);
  while (coats.list.length >= COATS) {
    const seen = coats.list.map((_, i) => shows(coats.list, i));
    coats.list.splice(seen.indexOf(Math.min(...seen)), 1);
  }
  const coat: Coat = { colour, left: 0, right: 0, since: hoursAt(world) };
  coats.list.push(coat);
  return coat;
};

/** There is something to carry first. */
const needed = (world: World, craft: Entity, c: CraftData): boolean => {
  const { task, crate } = cartAt(world, HOME);
  const crates = world.get(craft, Hold)?.crates ?? [];
  const room = crates.length < (world.define(AIRFRAMES, c.airframe).cabin?.slots.length ?? 0);
  const waits = room && depot(world, HOME).some((q) => q.ready && q.to !== HOME);
  return task !== null || crate !== null || waits || crates.some((q) => q.to === HOME);
};
/** It stands still, it is whole, and nobody needs her for anything else. */
const may = (world: World, craft: Entity, c: CraftData): boolean =>
  c.read.landed &&
  !c.wrecked &&
  (c.engine === 'off' || c.engine === 'stopping') &&
  c.rotor.speed < SLOW &&
  c.condition >= FINE &&
  world.state(Mend).job === null &&
  HOURS(world) &&
  !needed(world, craft, c);

export const stop = (world: World): void => {
  const s = world.state(Painted);
  if (!s.job) return;
  s.job = null;
  letGo(world, SHE, BY);
};

const begin = (world: World, craft: Entity, tub: Crate): void => {
  const paint = paintIn(tub.kind);
  if (!paint || asleep(world, SHE)) return;
  const p = engage(world, SHE, BY);
  if (!p) return;
  if (p.aboard) {
    letGo(world, SHE, BY);
    return;
  }
  const s = world.state(Painted);
  const coat = coatFor(world, craft, colourOf(paint));
  // As far back on one side as on the other, if what is in there allows it.
  const more = tub.condition / (NEEDS / 2);
  const left = Math.min(1, Math.max(coat.left, (coat.left + coat.right + more) / 2));
  const right = Math.min(1, Math.max(coat.right, coat.right + more - (left - coat.left)));
  const side = coat.left < left ? 'left' : 'right';
  s.job = { ...{ craft, tub: tub.id, paint, left, right, side }, there: false, at: hoursAt(world) };
  const again = s.tub === tub.id;
  world.emit('paint:begin', { craft, paint, again });
  if (again) return;
  Object.assign(s, { tub: tub.id, changes: s.changes + 1, since: world.time });
  holdOff(world, PEACE);
};

const done = (world: World, job: Painting, coat: Coat, tub: Crate): void => {
  const s = world.state(Painted);
  // The last of it is for the tent poles.
  tub.condition = 0;
  s.changes++;
  s.since = world.time;
  stop(world);
  world.emit('paint:done', { craft: job.craft, paint: job.paint, left: coat.left, right: coat.right });
};

/** Lays on so much of a side. Returns what is left to do with the same brush when that side is done. */
const lay = (job: Painting, coat: Coat, tub: Crate, much: number): number => {
  const goes = Math.min(much, job[job.side] - coat[job.side]);
  coat[job.side] += goes;
  tub.condition = Math.max(0, tub.condition - goes * (NEEDS / 2));
  if (coat[job.side] < job[job.side] - 1e-6) return 0;
  if (job.side === 'left' && coat.right < job.right - 1e-6) job.side = 'right';
  return much - goes;
};
const finished = (job: Painting, coat: Coat): boolean =>
  sides.every((side) => coat[side] >= job[side] - 1e-6);

const near = (p: Point): boolean => Math.abs(p.x) < CLEAR && p.z > LONG[0] && p.z < LONG[1];
type Spot = Point & { readonly heading: number };
/** Their way to the next spot: never through the helicopter, and never into the tail. */
const wayFrom = (world: World, p: PersonData, at: Spot, to: Stand): Point[] => {
  const own = toSite(at, p.x, p.z);
  const end = fromSite(at, to.x, to.z);
  const beside = near(own) && own.x < 0 === to.x < 0;
  if (beside && Math.abs(own.z - to.z) < 3) return [end];
  const off = (q: Point): Point => fromSite(at, q.x < 0 ? -CLEAR : CLEAR, q.z);
  if (!near(own)) return [...wayTo(world, p, off(to)), end];
  const out = off(own);
  return [out, ...pathOn(world, out, off(to)), end];
};

/** From the nose back along one side, and then the other. It takes as long as it takes, also while you sleep. */
export const paints = (world: World): void => {
  const s = world.state(Painted);
  const you = playerAt(world);
  if (you?.place !== HOME || !may(world, you.entity, you.craft)) {
    stop(world);
    return;
  }
  // A shower has to be over before she gets her brush out again.
  if (rainAt(world, you.x, you.z) > (s.job ? DRY : DRY / 2)) {
    if (s.job?.there) world.emit('paint:rain', { craft: s.job.craft });
    stop(world);
    return;
  }
  if (!s.job) {
    const tub = you.craft.read.landedFor > WAITS ? tubIn(world, HOME) : undefined;
    if (tub) begin(world, you.entity, tub);
    return;
  }
  const { job } = s;
  const p = findPerson(world, SHE);
  const tub = depot(world, HOME).find((c) => c.id === job.tub);
  const coat = world.get(job.craft, Coats)?.list.at(-1);
  if (job.craft !== you.entity || !p || !tub || coat?.colour !== colourOf(job.paint)) {
    stop(world);
    return;
  }
  const { p: middle, q } = world.need(job.craft, Body);
  const at = { x: middle.x, z: middle.z, heading: quatToHeading(q) };
  const stand = standFor(job.side, coat[job.side]);
  const to = fromSite(at, stand.x, stand.z);
  const face = wrapAngle(at.heading + (job.side === 'left' ? 1 : -1) * (Math.PI / 2));
  const colour = colourOf(job.paint);
  const now = hoursAt(world);
  const hours = now - job.at;
  job.at = now;
  // Nobody sees her walk while hours go by like seconds, and some go by all at once.
  const fast = rushing(world) || hours > LEAP;

  if (fast) {
    halt(p, face);
    Object.assign(p, { x: to.x, z: to.z, heading: face });
  } else if (Math.hypot(p.x - to.x, p.z - to.z) > 0.12) {
    p.works = { does: 'brush', high: 0, until: Infinity, colour };
    job.there = false;
    const end = p.way.at(-1);
    if (end && Math.hypot(end.x - to.x, end.z - to.z) < 0.1) return;
    p.way = wayFrom(world, p, at, stand);
    p.pace = p.way.length > 1 ? WALK : SHUFFLES;
    p.face = face;
    return;
  }
  halt(p, face);
  if (Math.abs(wrapAngle(face - p.heading)) > 0.25) return;
  // Somewhere else each time the brush comes out of the pot.
  const dip = Math.floor((world.time - BRUSH.dips / 3) / BRUSH.round);
  p.works = {
    ...{ does: 'brush', until: Infinity, colour },
    high: stand.high + stand.sway * (2 * hash2(dip, 31, 0) - 1),
  };
  job.there = true;
  let much = hours / SIDE;
  if (!fast) much = Math.min(much, stand.to - coat[job.side]);
  for (let side = 0; side < sides.length; side++) much = lay(job, coat, tub, much);
  coat.since = now;
  if (finished(job, coat)) done(world, job, coat, tub);
};

/** Where she is at it, for a camera. */
export const standing = (world: World, craft: Entity): Point | undefined => {
  const { job } = world.state(Painted);
  const p = job?.craft === craft && job.there ? findPerson(world, SHE) : undefined;
  return p && { x: p.x, z: p.z };
};
