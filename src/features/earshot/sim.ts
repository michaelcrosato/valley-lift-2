import { defineSim, vec3, type Vec3, type World } from '#kernel/index.ts';
import { siteSpot } from '#world/site.ts';
import { dayOf } from '#features/clock/api.ts';
import { mine } from '#features/flight/api.ts';
import { blind, foggy } from '#features/fog/api.ts';
import { Ground } from '#features/ground/api.ts';
import {
  engage,
  findPerson,
  halt,
  HURRY,
  letGo,
  rouse,
  walkTo,
  type PersonData,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt, PLACES, standAt, type Place } from '#features/places/api.ts';
import { remark } from '#features/talk/api.ts';
import { calledFrom, CALLERS, Earshot, gapAt, type Caller, type Calling } from './api.ts';

const BY = 'earshot';
const EVERY = 0.05;
/** Metres from the pad at which they hear a helicopter come, and at which they give up on it. */
const HEARS = 1200;
const LOST = 1500;
/** Whoever took off here is leaving until they are this far away. In fog that is out of sight. */
const LEFT = 150;
/** m/s towards the pad, or away from it, that one can tell by the sound. */
const COMES = 1.5;
const GOES = -4;
/** Seconds of going away after which they put the pan down. */
const PATIENCE = 9;
/** Right above the pad, within so many metres. */
const OVER = 11;
/** How high in front of them they hold it, metres. */
const HIGH = 1.38;

type You = NonNullable<ReturnType<typeof playerAt>>;

const flies = ({ craft }: You): boolean => !craft.wrecked && craft.engine === 'running' && !craft.read.landed;
const away = (p: Place, you: You): number => Math.hypot(you.x - p.x, you.z - p.z);
/** How fast it comes closer, m/s. */
const closing = (world: World, p: Place, you: You): number => {
  const { v } = world.need(you.entity, Body);
  return -((you.x - p.x) * v.x + (you.z - p.z) * v.z) / Math.max(1, away(p, you));
};

const begin = (world: World, id: string, c: Caller): void => {
  const p = engage(world, c.who, BY);
  if (!p) return;
  if (p.aboard || p.holds) {
    letGo(world, c.who, BY);
    return;
  }
  rouse(world, c.who, 60);
  world.state(Earshot).calls[id] = { next: null, leaving: 0, over: false };
};

const end = (world: World, id: string, c: Caller, why: 'down' | 'seen' | 'gone'): void => {
  const { calls } = world.state(Earshot);
  const struck = calls[id]?.next !== null;
  Reflect.deleteProperty(calls, id);
  letGo(world, c.who, BY);
  if (struck) world.emit('earshot:end', { place: c.place, who: c.who, strikes: c.strikes, why });
};

/** Where it sounds. */
const source = (world: World, c: Caller, place: Place, p: PersonData): Vec3 => {
  const ground = world.use(Ground);
  return c.from
    ? siteSpot(place, ground.height(place.x, place.z) + c.from.y, c.from.x, c.from.z)
    : vec3(p.x, ground.height(p.x, p.z) + HIGH, p.z);
};

const strike = (world: World, c: Caller, call: Calling, place: Place, you: You): void => {
  const p = engage(world, c.who, BY);
  const spot = place.spots?.[c.spot];
  if (!p || !spot) return;
  const at = standAt(place, spot);
  if (call.next === null) {
    const goal = p.way.at(-1) ?? p;
    if (Math.hypot(goal.x - at.x, goal.z - at.z) > 0.3) walkTo(world, p, at, HURRY);
    if (Math.hypot(p.x - at.x, p.z - at.z) > 0.3) return;
    call.next = world.time + 0.6;
  }
  const pan = c.strikes === 'pan';
  if (pan) {
    halt(p, Math.atan2(you.x - p.x, p.z - you.z));
    p.tool = 'ladle';
  }
  if (world.time >= call.next) {
    const { place: where, who, strikes } = c;
    if (p.up < world.time + 30) rouse(world, who, 60);
    world.emit('earshot:blow', { place: where, who, strikes, ...source(world, c, place, p) });
    // Nobody keeps time like a clock, least of all in a hurry.
    call.next = world.time + gapAt(strikes, away(place, you)) * (0.95 + 0.1 * world.rng(BY).next());
  }
  if (pan) p.hammer = { high: HIGH, next: call.next };
};

const run = (world: World): void => {
  const s = world.state(Earshot);
  const you = playerAt(world);
  if (you?.craft.read.landed) s.from = you.place ?? null;
  else if (you && s.from !== null) {
    const from = world.content(PLACES).get(s.from);
    if (!from || away(from, you) > LEFT) s.from = null;
  }
  for (const [id, c] of world.content(CALLERS)) {
    const place = world.content(PLACES).get(c.place);
    if (!place) continue;
    const call = s.calls[id];
    const may = you !== undefined && flies(you) && (c.when?.(world) ?? true);
    if (!call) {
      if (!may || s.from === c.place || away(place, you) > HEARS || !blind(world, c.place)) continue;
      if (closing(world, place, you) > COMES || away(place, you) < LEFT) begin(world, id, c);
      continue;
    }
    if (!may) end(world, id, c, you?.place === c.place && you.craft.read.landed ? 'down' : 'gone');
    else if (!blind(world, c.place)) end(world, id, c, 'seen');
    else {
      call.leaving = closing(world, place, you) < GOES ? call.leaving + EVERY : 0;
      if (away(place, you) > LOST || call.leaving > PATIENCE) {
        end(world, id, c, 'gone');
        continue;
      }
      const first = call.next === null;
      strike(world, c, call, place, you);
      const { place: where, who, strikes } = c;
      if (first && call.next !== null) world.emit('earshot:begin', { place: where, who, strikes });
      const { height, speed } = you.craft.read;
      if (!call.over && call.next !== null && away(place, you) < OVER && height > 7 && speed < 6) {
        call.over = true;
        world.emit('earshot:over', { place: where, who, strikes });
      }
    }
  }
};

const byDagny = (_: World, e: { readonly who: string }): boolean => e.who === 'dagny';

/** In fog a place is found by ear: somebody strikes a pan or rings a bell, faster the closer you come. */
export default defineSim({
  id: 'earshot',
  requires: ['flight', 'fog', 'ground', 'people', 'physics', 'places'],
  states: [Earshot],
  systems: [{ id: 'earshot.call', phase: 'story', every: EVERY, run }],
  content: [
    remark('earshot.first', {
      on: 'earshot:begin',
      who: 'dagny',
      when: [byDagny],
      once: true,
      urgency: 'now',
    }),
    remark('earshot.again', { on: 'earshot:begin', who: 'dagny', ways: 3, when: [byDagny], every: 200 }),
    remark('earshot.over', { on: 'earshot:over', who: 'dagny', when: [byDagny], once: true, after: 1 }),
    remark('earshot.seen', {
      on: 'earshot:end',
      who: 'dagny',
      when: [byDagny, (_, e) => e.why === 'seen'],
      once: true,
      after: 0.6,
    }),
    // Instead of whatever else she would say about a landing at home.
    remark('earshot.down', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 3,
      when: [
        mine,
        (_, e) => e.aloft >= 8,
        (world) => playerAt(world)?.place === 'larkspur',
        (world) => calledFrom(world, 'larkspur'),
        foggy,
        (world) => findPerson(world, 'dagny')?.tool === 'ladle',
      ],
      once: dayOf,
      after: 1.2,
    }),
  ],
});
