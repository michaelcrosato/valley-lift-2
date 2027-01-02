import { quatToHeading, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import {
  findPerson,
  halt,
  reachTo,
  walkTo,
  WALK,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { Table, type At, type Post, type TableData } from './api.ts';
import {
  downFrom,
  gripAt,
  holder,
  keep,
  newPose,
  poseOf,
  RIM,
  tipped,
  TIPS,
  wheel,
  type Bearer,
  type Pose,
} from './pose.ts';

/** Who has asked them. */
export const BY = 'table';
/** Metres that a table may be off without anybody minding. */
const NEAR = 0.25;

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);
/** Sends them there, and says whether they are there and look that way. */
export const goes = (world: World, p: PersonData, to: Post, pace: number): boolean => {
  if (p.way.length === 0 && far(p, to) < 0.12) {
    if (p.face !== to.heading) halt(p, to.heading);
    return Math.abs(wrapAngle(p.heading - to.heading)) < 0.08;
  }
  if (far(p.way.at(-1) ?? p, to) > 0.1) walkTo(world, p, to, pace);
  return false;
};

const becomes = (world: World, s: TableData, at: At): void => {
  s.at = at;
  s.since = world.time;
};
const bearer = (world: World, p: PersonData): Bearer => {
  const { x, z, heading } = p;
  const under = fromSite(p, 1.2, 0);
  return { x, y: world.use(Ground).height(under.x, under.z), z, heading };
};
/** Where it is now, in the game. Nowhere while it is slung: then it is a load like any other. */
export const poseNow = (world: World, out: Pose = newPose()): Pose | undefined => {
  const s = world.state(Table);
  const p = s.by === null ? undefined : findPerson(world, s.by);
  return poseOf(out, s, world.time, p && bearer(world, p));
};

/** It stands there from now on, and nobody saw it come. */
export const put = (world: World, at: Post): void => {
  const s = world.state(Table);
  const y = world.use(Ground).height(at.x, at.z);
  Object.assign(s, { stood: { ...at, y }, from: null, by: null, was: null });
  becomes(world, s, 'stands');
};
/** It is gone. */
export const noTable = (world: World): void => {
  const s = world.state(Table);
  Object.assign(s, { stood: null, from: null, by: null, was: null, load: null, to: null });
  becomes(world, s, 'none');
};

/** They let it down onto its legs where they are. */
const setsDown = (world: World, s: TableData, p: PersonData): void => {
  halt(p);
  s.from = keep(poseNow(world)!);
  s.stood = downFrom(bearer(world, p), s.rolled);
  p.wide = false;
  becomes(world, s, 'sets');
};
/** Whatever they are at with it, it gets its feet on the ground, and then they have their hands free. */
export const letsDown = (world: World, s: TableData, p: PersonData): boolean => {
  const time = world.time - s.since;
  if (s.at === 'rolls') setsDown(world, s, p);
  if (s.at === 'tips' && time >= TIPS) rolls(world, s, p);
  if (s.at === 'sets' && time >= TIPS) stands(world, s, p);
  return s.at === 'stands';
};
const rolls = (world: World, s: TableData, p: PersonData): void => {
  Object.assign(s, { from: null, stood: null, was: wheel(p) });
  p.wide = true;
  becomes(world, s, 'rolls');
};
const stands = (world: World, s: TableData, p: PersonData): void => {
  Object.assign(s, { from: null, by: null, was: null });
  p.hand = null;
  becomes(world, s, 'stands');
  const { x, y, z } = s.stood!;
  world.emit('table:stands', { who: p.who, x, y, z });
};

/** Tips it, rolls it there like a wheel, and sets it down. Says whether it stands there. Ask ten times a second. */
export const brings = (world: World, s: TableData, p: PersonData, to: Post): boolean => {
  switch (s.at) {
    case 'stands': {
      if (!s.stood) return false;
      if (far(s.stood, to) < NEAR) return true;
      const from = holder(s.stood, toward(s.stood, to));
      if (!goes(world, p, from, WALK * 1.1)) return false;
      s.from = keep(poseNow(world)!);
      s.rolled = p.heading - s.stood.heading;
      s.by = p.who;
      becomes(world, s, 'tips');
      return false;
    }
    case 'rolls':
      if (goes(world, p, holder(to, to.heading), WALK * 0.85)) setsDown(world, s, p);
      return false;
    case 'tips':
    case 'sets':
      if (world.time - s.since < TIPS) return false;
      if (s.at === 'tips') rolls(world, s, p);
      else stands(world, s, p);
      return false;
    default:
      return false;
  }
};

/** Every tick, after everybody has moved: a wheel turns as far as it goes, and a hand stays on it. */
export const turns = (world: World): void => {
  const s = world.state(Table);
  if (s.at !== 'tips' && s.at !== 'rolls' && s.at !== 'sets') return;
  const p = s.by === null ? undefined : findPerson(world, s.by);
  if (!p) return;
  if (s.at === 'rolls') {
    const now = wheel(p);
    const [x, z] = s.was ? [now.x - s.was.x, now.z - s.was.z] : [0, 0];
    s.rolled += (x * Math.sin(p.heading) - z * Math.cos(p.heading)) / RIM;
    s.was = now;
  }
  if (p.busy === BY) reachTo(p, gripAt(tipped(s, world.time)));
};

/** Where it is on the ground, slung or not, unless it is in the air or in somebody's hands. */
export const lies = (world: World): Post | undefined => {
  const s = world.state(Table);
  if (s.at === 'stands') return s.stood ?? undefined;
  const body = s.load === null ? undefined : world.get(s.load, Body);
  return body && { x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) };
};
