import { quatToHeading, wrapAngle, type Entity, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { footing, Ground } from '#features/ground/api.ts';
import { footprint, type SlungData } from '#features/hook/api.ts';
import { gapTo, nearSide, walkTo, type PersonData, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import type { Does, Task } from './api.ts';

/** How far from the middle of a helicopter they kneel to reach under it, and how far from a ring, metres. */
const KNEELS = 1.5;
export const STOOPS = 0.52;

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);

export const now = (world: World, t: Task, does: Does): void => {
  t.does = does;
  t.since = world.time;
};
export const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.12;
export const send = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace: number,
): void => {
  if (far(p.way.at(-1) ?? p, to) > 0.1) walkTo(world, p, to, pace);
};

/** Where they stand to pick the ring up: beside it, on the side they come from, but not between it and the load. */
export const besideRing = (world: World, p: PersonData, load: Entity, { ring }: SlungData): Point => {
  const wall = footprint(world, load);
  const ground = world.use(Ground);
  let best: Point = ring;
  let least = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    const at = { x: ring.x + Math.sin(a) * STOOPS, z: ring.z - Math.cos(a) * STOOPS };
    const y = ground.height(at.x, at.z, ring.y + 1);
    const stands = Math.abs(y - ring.y) < 0.5 && footing(world, { ...at, y }, 0.3);
    const cost = far(at, p) + (gapTo(wall, at) < 0.5 ? 20 : 0) + (stands ? 0 : 50);
    if (cost >= least) continue;
    least = cost;
    best = at;
  }
  return best;
};
/** And where they kneel beside the helicopter. */
export const besideHook = (world: World, p: Point, craft: Entity): Point & { heading: number } => {
  const body = world.need(craft, Body);
  const heading = quatToHeading(body.q);
  const side = nearSide(body, p);
  const { hook } = world.define(AIRFRAMES, world.need(craft, Craft).airframe);
  const at = fromSite({ x: body.p.x, z: body.p.z, heading }, side * KNEELS, hook?.z ?? 0);
  return { ...at, heading: wrapAngle(heading - (side * Math.PI) / 2) };
};
