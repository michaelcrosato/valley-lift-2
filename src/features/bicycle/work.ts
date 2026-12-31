import { quatToHeading, TICK, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { reached } from '#features/casper/api.ts';
import { carry, Guide, perchedOn } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { COPING, inBridge, onRoad, ROAD, toBridge } from '#features/narrows/api.ts';
import {
  engage,
  findPerson,
  halt,
  HANGS,
  homeOf,
  HURRY,
  letGo,
  reachTo,
  walkTo,
  WALK,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { PLACES, playerAt as pilotAt, standAt } from '#features/places/api.ts';
import { Bicycle, type At, type BicycleData, type Hers, type His, type Stood } from './api.ts';
import { beside, GRIP, holder, keep, LIFTS, newPose, poseOf, STRAPPED, TIES, type Pose } from './pose.ts';

/** Who has asked them. */
export const BY = 'bicycle';
export const [HE, SHE] = ['casper', 'ylva'] as const;
export const TOWN = 'sorrel';
/** What it weighs. */
const KG = 14;
/** Where he has built it: beside his mother's stall, on the right of where he stands. In the town's axes. */
const STALL = { x: -17.95, z: 9.1, turn: 110 } as const;
/** A helicopter has to stand so long before anybody comes near it. */
const RESTS = 0.8;
/** Seconds to undo two straps. */
export const UNDOES = 6.5;
/** Metres from which nobody sees who puts a bicycle somewhere. */
const UNSEEN = 420;
/** Where he waits behind the door until he can wheel it straight along the side, in the craft's axes. */
const LINE = { x: -2.5, z: 3.7 } as const;

/** Where the middle of the helicopter is when its left skid lies on her wall, in the world. The way it looks is the road's. */
const MARK = { x: COPING.off + 1.15, z: -48 } as const;
export const mark = { ...inBridge(MARK.x, MARK.z), heading: onRoad(0, 0).heading } as const;
/** How far from the parapet she stands, and where the bicycle does afterwards. */
const HER = 2.5;
const STANDS = 3.03;
/** She comes when you are as near as this, and goes back to her soup if you have gone that far away again. Metres. */
const [COMES, GOES] = [270, 420] as const;
/** She talks you in from as near as this. */
const TALKS = 13;
/** Metres along the wall that her arms reach. */
const REACH = 1.1;
/** Seconds the skid has to be on the wall, or off it, before anybody believes it. */
const BELIEVES = { on: 0.35, off: 0.7 } as const;

/** Your helicopter, where it is, and how it stands. */
const playerAt = (
  world: World,
): (NonNullable<ReturnType<typeof pilotAt>> & { readonly body: BodyData }) | undefined => {
  const p = pilotAt(world);
  return p && { ...p, body: world.need(p.entity, Body) };
};

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.12;
const send = (world: World, p: PersonData, to: Point & { heading: number }, pace: number): boolean => {
  if (arrived(p, to)) {
    if (p.face !== to.heading) halt(p, to.heading);
    // Whoever still turns has not arrived.
    return Math.abs(wrapAngle(p.heading - to.heading)) < 0.08;
  }
  if (far(p.way.at(-1) ?? p, to) > 0.1) walkTo(world, p, to, pace);
  return false;
};
const standsOn = (world: World, p: PersonData): number => p.y ?? world.use(Ground).height(p.x, p.z);

/** Where it is now, in the game. */
export const poseNow = (world: World, out: Pose = newPose()): Pose | undefined => {
  const s = world.state(Bicycle);
  const p = findPerson(world, HE);
  const you = playerAt(world);
  return poseOf(out, s, world.time, {
    ...(p && { who: { x: p.x, y: standsOn(world, p), z: p.z, heading: p.heading } }),
    ...(you && { craft: you.body }),
  });
};
const becomes = (world: World, s: BicycleData, at: At): void => {
  s.at = at;
  s.since = world.time;
};

/** Beside the stall, as good as new. */
const atStall = (world: World): Stood => {
  const at = standAt(world.define(PLACES, TOWN), STALL);
  return { ...at, y: world.use(Ground).height(at.x, at.z) };
};
/** He has built one, or the next one. */
export const build = (world: World): void => {
  const s = world.state(Bicycle);
  Object.assign(s, { stood: atStall(world), from: null, undone: 0, broken: false });
  becomes(world, s, 'stands');
};
/** Whatever has become of it stands beside the stall again as soon as nobody can see how. */
export const tidy = (world: World, on: boolean): void => {
  const s = world.state(Bicycle);
  if (on || s.at === 'down' || s.at === 'over' || !reached('home')(world)) return;
  if (s.at === 'aboard' && !s.broken) return;
  const you = playerAt(world);
  if (you && far(you, world.define(PLACES, TOWN)) < UNSEEN) return;
  if (s.stood && s.at === 'stands' && far(s.stood, atStall(world)) < 0.1) return;
  build(world);
};

/** He puts it on its stand where he is. */
const putDown = (world: World, s: BicycleData, p: PersonData): void => {
  s.stood = beside({ x: p.x, y: standsOn(world, p), z: p.z, heading: p.heading });
  s.from = null;
  p.works = null;
  becomes(world, s, 'stands');
};

/** Out of the stall with it, along the side of the helicopter, up onto the step, and two straps round it. */
const his = (world: World, s: BicycleData): void => {
  const p = engage(world, HE, BY);
  const you = playerAt(world);
  if (!p || !you) return;
  const now = (does: His): void => {
    s.his = { does, since: world.time };
  };
  const time = world.time - s.his.since;
  const { read, wrecked } = you.craft;
  const here = !wrecked && read.landed && you.place === TOWN;
  const rests = here && read.landedFor > RESTS;
  const craft = { x: you.body.p.x, z: you.body.p.z, heading: quatToHeading(you.body.q) };
  const along = (x: number, z: number): Point & { heading: number } => ({
    ...fromSite(craft, x, z),
    heading: craft.heading,
  });
  switch (s.his.does) {
    case 'waits': {
      if (s.at !== 'stands' || !s.stood) return;
      if (rests) now('takes');
      else send(world, p, holder(s.stood), WALK);
      return;
    }
    case 'takes':
      if (!s.stood) return;
      if (!rests) now('waits');
      else if (send(world, p, holder(s.stood), HURRY * 0.7) && time > 0.6) {
        becomes(world, s, 'rolls');
        now('brings');
      }
      return;
    case 'brings':
    case 'lines': {
      if (!here) {
        putDown(world, s, p);
        now('waits');
        return;
      }
      // It gets as near as the skid lets it.
      const to = s.his.does === 'brings' ? along(LINE.x, LINE.z) : along(STRAPPED.x - 0.7, STRAPPED.z + 0.18);
      if (!send(world, p, to, s.his.does === 'brings' ? WALK * 1.05 : WALK * 0.8)) return;
      if (s.his.does === 'brings') {
        now('lines');
        return;
      }
      s.from = keep(poseNow(world)!);
      becomes(world, s, 'up');
      halt(p, craft.heading + Math.PI / 2);
      p.hand = null;
      now('lifts');
      return;
    }
    case 'lifts':
    case 'straps': {
      if (!here) {
        carry(you.craft, BY, 0);
        p.heading = craft.heading;
        putDown(world, s, p);
        now('waits');
        return;
      }
      const lifts = s.his.does === 'lifts';
      p.works ??= { does: lifts ? 'lift' : 'twist', high: lifts ? 0.9 : 0.72, until: Infinity };
      if (time < (lifts ? LIFTS.up : TIES)) return;
      p.works = null;
      if (lifts) {
        becomes(world, s, 'aboard');
        s.from = null;
        carry(you.craft, BY, KG, STRAPPED.z);
        now('straps');
      } else {
        s.undone = 0;
        s.stood = null;
        world.emit('bicycle:up', { x: p.x, y: standsOn(world, p) + 0.7, z: p.z });
        now('returns');
      }
      return;
    }
    case 'returns': {
      const post = homeOf(world, p);
      if (post && far(p, post) > 0.4 && far(p, post) < 200) {
        if (far(p.way.at(-1) ?? p, post) > 0.3) walkTo(world, p, post, WALK);
        return;
      }
      letGo(world, HE, BY);
    }
  }
};
/** It is up there, strapped, and he has let go of it. */
export const strapped = (s: BicycleData): boolean => s.at === 'aboard' && s.his.does !== 'straps';

/** On her wall, and with which skid. */
const resting = (world: World): -1 | 0 | 1 => {
  const you = playerAt(world);
  if (!you) return 0;
  const own = toBridge(you.x, you.z);
  if (Math.abs(Math.abs(own.x - COPING.off) - 1.15) > 0.7 || own.z > -35 || own.z < -62) return 0;
  return perchedOn(world, you.craft, you.body);
};
/** The left skid is on the wall, and has been for a moment. */
export const perched = (world: World): boolean => world.state(Bicycle).rest.told === -1;

const look = (world: World, s: BicycleData): void => {
  const w = s.rest;
  const side = resting(world);
  if (side !== w.side) Object.assign(w, { side, since: world.time });
  if (w.told === side || world.time - w.since < BELIEVES[side === 0 ? 'off' : 'on']) return;
  const before = w.told;
  w.told = side;
  if (side === -1) {
    s.goes++;
    world.emit('bicycle:perched', { goes: s.goes });
  } else if (side === 1) world.emit('bicycle:wrong', { goes: s.goes });
  else if (before === -1 && s.undone < 1) world.emit('bicycle:off', { undone: s.undone });
};

/** Down from her post to the wall, two straps, over with it, and the bell. */
const hers = (world: World, s: BicycleData, on: boolean): void => {
  const { does } = s.hers;
  if (does === 'done') return;
  const now = (next: Hers): void => {
    s.hers = { does: next, since: world.time };
  };
  const you = playerAt(world);
  const away = you ? far(you, mark) : Infinity;
  if (does === 'waits') {
    if (on && s.at === 'aboard' && away < COMES && engage(world, SHE, BY)) now('comes');
    return;
  }
  const p = engage(world, SHE, BY);
  if (!p) return;
  const time = world.time - s.hers.since;
  // To the right of the road from where the road looks: that is where the wall is, and you.
  const wall = mark.heading + Math.PI / 2;
  const by = (z: number, x: number = HER): Point & { heading: number } => ({
    ...inBridge(x, z),
    heading: wall,
  });
  switch (does) {
    case 'comes':
    case 'stands': {
      if (!on || s.at !== 'aboard' || away > GOES) {
        p.works = null;
        now('returns');
        return;
      }
      look(world, s);
      const pose = poseNow(world);
      const own = pose && toBridge(pose.p.x, pose.p.z);
      const rests = perched(world);
      // She goes along the wall with you, but not far.
      const near = rests && own ? Math.min(MARK.z + 3, Math.max(MARK.z - 2, own.z)) : MARK.z + STRAPPED.z;
      const there = send(world, p, by(near), does === 'comes' ? HURRY : WALK);
      if (there && does === 'comes') now('stands');
      if (!there || !rests || !own || !pose || Math.abs(own.z - near) > REACH) {
        if (does === 'stands') p.works = null;
        return;
      }
      const high = pose.p.y + 0.36 - ROAD;
      if (p.works?.does === 'twist') p.works.high = high;
      else p.works = { does: 'twist', high, until: Infinity };
      const before = s.undone;
      s.undone = Math.min(1, s.undone + 0.1 / UNDOES);
      if (before < 0.5 && s.undone >= 0.5) world.emit('bicycle:strap', { left: 1 });
      if (s.undone < 1) return;
      s.from = keep(pose);
      s.stood = { ...inBridge(STANDS, own.z), y: ROAD, heading: mark.heading };
      becomes(world, s, 'over');
      if (you) carry(you.craft, BY, 0);
      p.works = { does: 'lift', high: 1.15, until: Infinity };
      now('lifts');
      return;
    }
    case 'lifts':
      if (p.works) p.works.high = 1.15 - 0.45 * Math.min(1, time / LIFTS.over);
      if (time < LIFTS.over) return;
      p.works = null;
      s.from = null;
      becomes(world, s, 'down');
      world.emit('bicycle:given', { goes: s.goes });
      now('rings');
      return;
    case 'rings': {
      const { z } = toBridge(s.stood!.x, s.stood!.z);
      if (!send(world, p, by(z - 0.7), WALK)) {
        s.hers.since = world.time;
        return;
      }
      // Twice, because once is only trying it.
      if (time > 2.6) {
        p.hand = null;
        now('returns');
      }
      return;
    }
    case 'returns': {
      const post = homeOf(world, p);
      if (post && !send(world, p, post, WALK)) return;
      letGo(world, SHE, BY);
      now(s.at === 'down' ? 'done' : 'waits');
    }
  }
};
/** Seconds after she has her hand on it at which it rings. */
const RINGS = [0.75, 1.5] as const;
/** Where the bell is, in the axes of somebody 1.76 m tall who stands there. */
const BELL = { x: 0.33, y: 1.09, z: -0.36 } as const;

/** While she stands at the wall you hear from her every metre, and the helicopter holds still where she wants it. */
const guide = (world: World, s: BicycleData): void => {
  const you = playerAt(world);
  if (!you) return;
  const talks =
    s.at === 'aboard' &&
    s.hers.does === 'stands' &&
    far(you, mark) < TALKS &&
    Math.abs(you.y - COPING.y - 1.74) < 9;
  const said = world.get(you.entity, Guide);
  if (talks && !said) world.add(you.entity, Guide, { by: BY, ...mark, y: COPING.y + 1.74 });
  else if (!talks && said?.by === BY) world.remove(you.entity, Guide);
};

/** Everybody goes on with what they were at. `on` while the job is on and it has not been handed over. */
export const work = (world: World, on: boolean): void => {
  const s = world.state(Bicycle);
  if (on || s.his.does === 'returns') his(world, s);
  hers(world, s, on);
  guide(world, s);
};
/** Nobody asks him for anything any more. */
export const stopWork = (world: World): void => {
  const s = world.state(Bicycle);
  const p = findPerson(world, HE);
  if (p?.busy === BY) {
    if (s.at === 'rolls' || s.at === 'up' || (s.at === 'aboard' && s.his.does === 'straps')) {
      const you = playerAt(world);
      if (you) carry(you.craft, BY, 0);
      putDown(world, s, p);
    }
    letGo(world, HE, BY);
  }
  s.his = { does: 'waits', since: world.time };
};

/** Hands do not jump. */
export const hands = (world: World): void => {
  const s = world.state(Bicycle);
  const he = s.at === 'rolls' || s.his.does === 'takes' ? findPerson(world, HE) : undefined;
  if (he?.busy === BY && (s.at === 'rolls' || he.way.length === 0)) reachTo(he, GRIP);
  if (s.hers.does !== 'rings') return;
  const she = findPerson(world, SHE);
  if (she?.busy !== BY || she.way.length > 0) return;
  const time = world.time - s.hers.since;
  reachTo(she, time < 1.9 ? BELL : HANGS);
  if (RINGS.some((at) => Math.round((time - at) / TICK) === 0)) {
    const pose = poseNow(world);
    if (pose) world.emit('bicycle:bell', { ...pose.p, y: pose.p.y + 1.06 });
  }
};
