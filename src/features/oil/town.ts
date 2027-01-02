import { DEG, quatToHeading, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { wayTo, type PersonData, type Point, type Wall } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { berth, DRUMS, Oil, rackAt, RAILS, TOWN, type Rolling } from './api.ts';
import type { Net } from './net.ts';
import { bent, off, toward } from './way.ts';

/** The middle of the square, where it comes down, in the axes of Sorrel. */
export const SQUARE = { x: 5.4, z: 27.5, turn: 3 } as const;
/** The tablecloth, metres. */
export const CLOTH = { wide: 2, long: 2.8 } as const;

/** A drum on its side: metres to its outside, and half its length. */
export const ROUND = 0.298;
export const HALF = 0.4425;
/** From the middle of the net to each of its drums, and how each is turned there. From assets/places/slung.py. */
const APART = 0.302;
const CORNERS = [
  { x: -APART, z: -APART, turn: 200 },
  { x: -APART, z: APART, turn: 95 },
  { x: APART, z: -APART, turn: -70 },
  { x: APART, z: APART, turn: 15 },
] as const;
/** Whoever comes with a drum is straight before it from here on. */
const LINED = -3.3;
/** How wide the bends are that a drum rolls round. */
const BEND = 1.3;

export const squareAt = (world: World): Point & { heading: number } =>
  standAt(world.define(PLACES, TOWN), SQUARE);
/** What people walk round. */
export const rackWall = (world: World): Wall => {
  const at = rackAt(world);
  return {
    ...fromSite(at, 0, (RAILS.ramp + 1.36) / 2),
    heading: at.heading,
    wide: 1,
    long: 1.36 - RAILS.ramp,
  };
};
/** How high above the ground that is, and the top of the rails. */
export const STANDS = ROUND + RAILS.high;
export const RAIL_TOP = RAILS.high;
/** A wedge as high as the one that keeps the last from rolling back touches it so far from its middle. */
export const WEDGED = Math.sqrt(ROUND ** 2 - (ROUND - 0.1) ** 2);
/** How high the rails lift a drum there, metres. */
export const raised = (world: World, at: Point): number => {
  const rack = rackAt(world);
  const [dx, dz] = [at.x - rack.x, at.z - rack.z];
  const along = dz * Math.cos(rack.heading) - dx * Math.sin(rack.heading);
  const across = dx * Math.cos(rack.heading) + dz * Math.sin(rack.heading);
  if (Math.abs(across) > 1 || along > 3) return 0;
  const up = (along - RAILS.ramp) / (RAILS.from - RAILS.ramp);
  return RAILS.high * Math.max(0, Math.min(1, up));
};
/** Metres from the end of its way at which a drum is on the rails. */
export const onRails = (i: number): number => RAILS.first - i * RAILS.apart - RAILS.from;

/** Which way things go from the net to the rack, compass radians. */
export const outward = (world: World, p: PersonData, { body }: Pick<Net, 'body'>): number => {
  const from = { x: body.p.x, z: body.p.z };
  const [first] = wayTo(world, { ...p, ...from }, fromSite(rackAt(world), 0, LINED));
  return toward(from, first!);
};
const cornerOf = ({ body }: Pick<Net, 'body'>, i: number): Point =>
  fromSite({ x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) }, CORNERS[i]!.x, CORNERS[i]!.z);
/**
 * One after the other. Each falls to the left of the way it will go, so those on the left come first, and of two the one at
 * the back: whoever tips it over stands behind it.
 */
export const inOrder = (n: Pick<Net, 'body'>, heading: number): number[] => {
  const middle = { x: n.body.p.x, z: n.body.p.z };
  const late = (i: number): number => {
    const at = cornerOf(n, i);
    const [dx, dz] = [at.x - middle.x, at.z - middle.z];
    const ahead = dx * Math.sin(heading) - dz * Math.cos(heading);
    const right = dx * Math.cos(heading) + dz * Math.sin(heading);
    return ahead + 2 * right;
  };
  return Array.from({ length: DRUMS }, (_, i) => i).sort((a, b) => late(a) - late(b));
};

/** Where a drum stands, its way to its place in the rack from where it comes to lie, and how it is turned at first. */
export const wayFor = (
  world: World,
  p: PersonData,
  n: Pick<Net, 'body'>,
  drum: number,
): Pick<Rolling, 'stood' | 'way' | 'turned' | 'place'> => {
  const stood = cornerOf(n, drum);
  const { rack, rolls } = world.state(Oil);
  const place = rack.length + rolls.length;
  const lined = fromSite(rackAt(world), 0, LINED);
  let heading = outward(world, p, n);
  let way: Point[] = [];
  // Which way it falls depends on where it goes, and the other way round.
  for (let k = 0; k < 2; k++) {
    const lies = off(stood, heading, 0, -(ROUND + HALF));
    way = [lies, ...wayTo(world, { ...p, ...lies }, lined), berth(world, place)];
    heading = toward(way[0]!, way[1]!);
  }
  // The same side of it is up when it lies as when it stood.
  const turned = wrapAngle(heading - quatToHeading(n.body.q) + Math.PI + CORNERS[drum]!.turn * DEG);
  return { stood, way: bent(way, BEND), turned, place };
};
