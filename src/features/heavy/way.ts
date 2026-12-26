import { headingToQuat, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Body, Physics, type SolidKind } from '#features/physics/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { Heavy, heavy } from './api.ts';

/**
 * The way out of the camp with more than it can hold up. A wood stands to the east, seventy metres from the pad, and the
 * mast of the radio to the north. With the wood behind it the meadow falls ten metres in four hundred, thirty degrees wide,
 * and there is nothing on it. This is where the run-up ends.
 */
export const OUT = { x: -1092, z: 1333 } as const;

/** It has got away when it is as high as this above the ground, or has come so far from the pad, metres. */
const HIGH = 24;
const FAR = 250;
/** On the pad again, whatever happened before does not count. */
const BACK = 40;
/** With this speed it carries itself, m/s. */
export const FLIES = 17;
/** Lower than this it still hangs on the air it pushes against the ground, metres. */
const LOW = 12;

const off = (world: World): number => {
  const you = playerAt(world);
  const pad = world.define(PLACES, HOME);
  return you ? Math.hypot(you.x - pad.x, you.z - pad.z) : Infinity;
};

export const watch = (world: World): void => {
  const s = world.state(Heavy);
  const c = playerCraft(world)?.craft;
  if (!c || !heavy(world) || (c.read.landed && off(world) < BACK)) s.away = false;
  else if (c.read.height > HIGH || off(world) > FAR) s.away = true;
};

/** It is still on the pad, or low over the meadow, with all of it aboard. */
export const leaving = (world: World): boolean => heavy(world) && !world.state(Heavy).away;

/** Low and slow somewhere on the way: it will not climb out of that by itself. */
export const sags = (world: World): boolean => {
  const c = playerCraft(world)?.craft;
  return c !== undefined && heavy(world) && c.read.height < LOW && c.read.speed < FLIES;
};

/** Metres for the blades, and from the skids up to them. */
const BLADES = 9;
const DISC = 3.5;

/** What it would fly into so far in that direction, if it stayed as high as it is or climbed at this rate. */
const inWay = (
  world: World,
  heading: number,
  metres: readonly number[],
  climbs: (m: number) => number,
): SolidKind | undefined => {
  const you = playerCraft(world);
  if (!you) return undefined;
  const { p } = world.need(you.entity, Body);
  const ground = world.use(Ground);
  const things = world.use(Physics);
  const level = headingToQuat(heading);
  for (const m of metres) {
    const [x, z] = [p.x + Math.sin(heading) * m, p.z - Math.cos(heading) * m];
    const skids = p.y - 1.75 + climbs(m);
    for (const tree of ground.trees(x, z, BLADES)) if (tree.y + tree.height > skids) return 'tree';
    const thing = things.discHits({ x, y: skids + DISC, z }, level, BLADES, 2.5);
    if (thing) return thing;
  }
  return undefined;
};

/** She looks at least so many metres ahead: a slow one takes as long to turn round. */
const LEAST = 55;
/** Metres it still goes when somebody holds the stick right forward, hears her, and lets go two seconds later. */
const stops = (speed: number): number => 2 * speed + 4 + (speed + 4) ** 2 / 3.6;

/** Beside the camp, and on the way into something that is higher than it will be by then. */
export const ahead = (world: World): SolidKind | undefined => {
  const you = playerCraft(world);
  if (!you || you.craft.read.landed || you.craft.read.speed < 3.5 || !leaving(world)) return undefined;
  const { v } = world.need(you.entity, Body);
  const { speed } = you.craft.read;
  const far = Math.max(LEAST, stops(speed));
  return inWay(
    world,
    Math.atan2(v.x, -v.z),
    Array.from({ length: Math.ceil(far / BLADES) }, (_, i) => (i + 1) * BLADES),
    (m) => (v.y * m) / speed,
  );
};

/** The nose points at something that would end the run-up before it has begun. */
export const facing = (world: World): boolean => {
  const c = playerCraft(world)?.craft;
  return (
    c !== undefined && inWay(world, c.read.heading, [20, 32, 44, 56, 68, 80, 92, 104], () => 3) !== undefined
  );
};
