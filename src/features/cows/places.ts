import { wrapAngle, type World } from '#kernel/index.ts';
import type { Site } from '#world/site.ts';
import { fromSite } from '#world/site.ts';
import { ARNICA } from '#features/arnica/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import type { Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import common from './site.json' with { type: 'json' };

/** The common beside Sorrel: where its middle is, and how far from there is still close enough. */
export const COMMON: Site = common;
const REACH = 55;
/** On a roof she would be higher above the ground than this, metres. */
const LEVEL = 1.2;

/** In the axes of Arnica: where a cow waits in her sling, side on to you, and where Runa stands beside her with the pole. */
const STALL = { x: 0.4, z: -20, turn: 90 } as const;
const POST = { x: 0.4, z: -16.3, turn: 0 } as const;
/** So near to there she has not left yet. */
const LEFT = 4;

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const stall = (world: World): Point & { readonly heading: number } =>
  standAt(world.define(PLACES, ARNICA), STALL);
export const post = (world: World): Point & { readonly heading: number } =>
  standAt(world.define(PLACES, ARNICA), POST);
export const inStall = (world: World, at: Point): boolean => far(stall(world), at) < LEFT;

/** Somewhere in the axes of the common. */
export const commonAt = (x: number, z: number): Point => fromSite(COMMON, x, z);
/** On this side of its fence, which is not round. */
const FENCE = COMMON.farm?.[0]?.points ?? [];
export const inFence = (at: Point): boolean => {
  const [x, z] = [at.x - COMMON.x, at.z - COMMON.z];
  let inside = false;
  for (const [i, [ax = 0, az = 0]] of FENCE.entries()) {
    const [bx = 0, bz = 0] = FENCE[(i + 1) % FENCE.length]!;
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  }
  return inside;
};
/** Outside the fence, in the gate, and where the grass begins. Axes of the common. */
const AROUND = 35;
const GATE = [
  [-28, 3.2],
  [-23, 3],
  [-17, 4.2],
] as const;
/** How somebody who would never climb a fence gets in from there. */
export const wayIn = (at: Point): Point[] => {
  if (inFence(at)) return [];
  const from = Math.atan2(at.x - COMMON.x, COMMON.z - at.z);
  const [[gx, gz]] = GATE;
  const round = wrapAngle(Math.atan2(gx, -gz) - from);
  const steps = Math.floor(Math.abs(round) / 0.4);
  const out = Array.from({ length: steps }, (_, i) => {
    const a = from + (round * (i + 0.5)) / steps;
    return commonAt(Math.sin(a) * AROUND, -Math.cos(a) * AROUND);
  });
  return [...out, ...GATE.map(([x, z]) => commonAt(x, z))];
};
/** Near enough to its gate for a cow to walk the rest. */
export const onCommon = (world: World, p: Point & { readonly y: number }): boolean =>
  far(p, COMMON) < REACH && p.y - world.use(Ground).height(p.x, p.z) < LEVEL;

/** Metres from the player's helicopter to there, or a very long way if nobody plays. */
export const seenFrom = (world: World, at: Point): number => {
  const you = playerCraft(world);
  return you ? far(world.need(you.entity, Body).p, at) : Infinity;
};
