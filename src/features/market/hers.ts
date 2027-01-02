import { quatToHeading, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Depot, freeSlot, Hold, newHold, weighHold } from '#features/cargo/api.ts';
import { AIRFRAMES, playerCraft } from '#features/flight/api.ts';
import type { Job } from '#features/jobs/api.ts';
import {
  CAREFUL,
  engage,
  halt,
  homeOf,
  letGo,
  WALK,
  walkTo,
  wave,
  type PersonData,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { BY, GOODS, Market, TOWN, YLVA, type Hands } from './api.ts';
import { mark, ROOM, waitsAt, type Post } from './spots.ts';

/**
 * At Six Arch there is no pad and no cart. You come down on the road behind the barrier, and Ylva puts her spoons in
 * herself. She has carved one for every evening that she has sat up there.
 */

/** She sets out when you are so near, and goes back to her soup when you have gone that far away again. Metres. */
const [COMES, GOES] = [270, 420] as const;
/** Seconds that a helicopter has to stand before she goes near it, and that it takes her to put the box in. */
const RESTS = 0.8;
const LIFTS = 1.7;
/** How far beside the middle of the helicopter she stands then. */
const BESIDE = 1.72;

const far = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
/** She goes there, along the road and not over the wall. True once she stands and looks where she should. */
const send = (world: World, p: PersonData, to: Post, pace: number): boolean => {
  if (p.way.length === 0 && far(p, to) < 0.15) {
    if (p.face !== to.heading) halt(p, to.heading);
    return Math.abs(wrapAngle(p.heading - to.heading)) < 0.1;
  }
  if (far(p.way.at(-1) ?? p, to) > 0.12) walkTo(world, p, to, pace);
  return false;
};

/** The player's helicopter on the road up there, standing still. */
export const onBridge = (world: World): boolean => {
  const you = playerCraft(world);
  if (!you || you.craft.wrecked || !you.craft.read.landed) return false;
  const { p } = world.need(you.entity, Body);
  return far(p, mark) < ROOM && Math.abs(p.y - mark.y) < 3;
};

/** `job` is the one that is under way, or nothing. */
export const hers = (world: World, job: Job | null): void => {
  const s = world.state(Market);
  const { does, since } = s.hers;
  const now = (next: Hands): void => {
    s.hers = { does: next, since: world.time };
  };
  const you = playerCraft(world);
  const body = you && world.need(you.entity, Body);
  const away = body ? far(body.p, mark) : Infinity;
  const waits = job !== null && job.data['carved'] === undefined && !s.over;
  if (does === 'post') {
    if (!waits || away > COMES) return;
    const p = engage(world, YLVA, BY);
    if (!p) return;
    p.holds = { kind: 'carved', mass: GOODS.carved.mass, fragile: 0, condition: 1 };
    now('comes');
    return;
  }
  const p = engage(world, YLVA, BY);
  if (!p) return;
  const time = world.time - since;
  if (does === 'returns') {
    const post = homeOf(world, p);
    if (post && !send(world, p, post, p.holds ? CAREFUL : WALK)) return;
    p.holds = null;
    letGo(world, YLVA, BY);
    now('post');
    return;
  }
  if (!waits || away > GOES || !you || !body) {
    p.works = null;
    now('returns');
    return;
  }
  const stands = onBridge(world) && you.craft.read.landedFor > RESTS;
  const { cabin } = world.define(AIRFRAMES, you.craft.airframe);
  const craft = { x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) };
  // To the door on the side on which she stands anyway.
  const right = Math.cos(craft.heading) * (p.x - craft.x) + Math.sin(craft.heading) * (p.z - craft.z) > 0;
  const door: Post = {
    ...fromSite(craft, right ? BESIDE : -BESIDE, cabin?.door.z ?? 0),
    heading: craft.heading + (right ? -1 : 1) * (Math.PI / 2),
  };
  switch (does) {
    case 'comes':
    case 'waits': {
      if (stands) {
        now('goes');
        return;
      }
      if (send(world, p, waitsAt, CAREFUL * 1.2) && does === 'comes') now('waits');
      return;
    }
    case 'goes':
      if (!stands) now('waits');
      else if (send(world, p, door, CAREFUL * 1.2)) {
        p.works = { does: 'lift', high: 0.95, until: world.time + LIFTS };
        now('lifts');
      }
      return;
    default: {
      if (!stands) {
        p.works = null;
        now('waits');
        return;
      }
      if (time < LIFTS) return;
      const hold = world.get(you.entity, Hold) ?? world.add(you.entity, Hold, newHold());
      const id = world.state(Depot).next++;
      const { mass } = GOODS.carved;
      hold.crates.push({
        ...{ id, kind: 'carved', mass, fragile: 0, condition: 1, to: TOWN, ready: true },
        at: { slot: freeSlot(hold.crates) },
      });
      weighHold(world, you.entity);
      job.data['carved'] = id;
      p.holds = null;
      p.works = null;
      wave(world, YLVA, 2.6);
      const { x, y, z } = body.p;
      world.emit('cargo:loaded', { craft: you.entity, crate: id, place: 'six-arch' });
      world.emit('market:given', { x, y, z });
      now('returns');
    }
  }
};
