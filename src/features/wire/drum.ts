import {
  add3,
  dist3,
  quatToHeading,
  rotate3,
  smoothstep,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { AIRFRAMES, playerCraft } from '#features/flight/api.ts';
import { footing, Ground } from '#features/ground/api.ts';
import { addLoad, eyeOf, hookOf, LOADS, Slung, type SlungData } from '#features/hook/api.ts';
import { bankAt, BREAKS, inBridge, onRoad, ROAD, toBridge, type Bank } from '#features/narrows/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { gapTo, type Point } from '#features/people/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { REEL, TABLE, Wire } from './api.ts';

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);

/** Where a helicopter stands to get at the drum while that is a table. In the axes of the camp. */
const HOP = { x: -4.5, z: -0.5, turn: 0 } as const;
/** Whatever stands so near to the camp is Dagny's business. */
const CAMP = 45;
/** Nobody sees from this far off that something comes or goes. */
export const UNSEEN = 250;

export interface Drum {
  readonly entity: Entity;
  readonly slung: SlungData;
  readonly body: BodyData;
}
export const drumOf = (world: World): Drum | undefined => {
  const { drum } = world.state(Wire);
  const slung = drum === null ? undefined : world.get(drum, Slung);
  const body = drum === null ? undefined : world.get(drum, Body);
  return drum === null || !slung || !body ? undefined : { entity: drum, slung, body };
};
/** It has come down so hard that nobody would put a plate on it. The wire still runs off. */
export const battered = ({ condition }: Pick<SlungData, 'condition'>): boolean => condition <= 0.5;
/** It stands still, whether its line is in a hook or not. */
export const stands = ({ slung }: Drum): boolean => !slung.up && slung.stood > 0.5;
/** And nobody has hold of its line. */
export const loose = (d: Drum): boolean => stands(d) && d.slung.craft === null;
/** Which side of the gap it stands on. */
export const bankOf = (d: Drum): Bank | undefined => (stands(d) ? bankAt(d.body.p) : undefined);
export const inCamp = (world: World, at: Point): boolean => far(world.define(PLACES, HOME), at) < CAMP;

/** How far the player is from something, or a very long way if nobody plays. */
export const seenFrom = (world: World, at: Point): number => {
  const you = playerCraft(world);
  return you ? far(world.need(you.entity, Body).p, at) : Infinity;
};

/** A whole one stands in the camp. */
export const kept = (world: World): boolean => {
  const d = drumOf(world);
  return d !== undefined && !battered(d.slung) && loose(d) && inCamp(world, d.body.p);
};
/** There is one in the camp, or somebody could put one there without being seen. */
export const inStock = (world: World): boolean =>
  kept(world) || seenFrom(world, world.define(PLACES, HOME)) > UNSEEN;

/** Sees to it that there is a drum in the camp. */
export const restock = (world: World): void => {
  if (kept(world)) return;
  const { x, z, heading } = standAt(world.define(PLACES, HOME), TABLE);
  world.state(Wire).drum = addLoad(world, REEL, vec3(x, world.use(Ground).height(x, z), z), heading);
};
/** What is left of the others is gone once nobody looks. */
export const tidy = (world: World): void => {
  const { drum } = world.state(Wire);
  for (const [e, s, b] of world.query(Slung, Body))
    if (
      s.kind === REEL &&
      e !== drum &&
      loose({ entity: e, slung: s, body: b }) &&
      seenFrom(world, b.p) > UNSEEN
    )
      world.despawn(e);
};

/** Metres of line that are missing between the drum and the hook of a helicopter. The knot takes a hand of it. */
const KNOT = 0.3;
export const missing = (world: World, d: Drum, craft: Entity): number => {
  const l = world.define(LOADS, d.slung.kind);
  const hook = hookOf(vec3(), world, craft);
  return hook ? Math.max(0, dist3(hook, eyeOf(vec3(), l, d.body)) - l.line + KNOT) : Infinity;
};

/** Somewhere to put a helicopter. `heading` only where there is one way in. */
export interface Stand extends Point {
  readonly y?: number;
  readonly heading?: number;
}
/** Metres from the middle of a helicopter to the sides that must not touch anything, and to what has to stand on stone. */
const HULL = 1.25;
const SKIDS = 2.6;
/** The road between the parapets. Behind the barrier, or in front of it, so that its tail comes over neither. */
const ROOM = 3.35;
const BLOCKED: Readonly<Record<Bank, readonly [number, number]>> = {
  far: [47.4, 50.2],
  hers: [-60.6, -57.6],
};
/** From the helicopter to the middle of the drum: half of that, and somebody who walks through there. */
const BETWEEN = 1.55;
const TAIL = 9.8;
const NOSE = 4.4;

/**
 * He pulls at the drum as he unwinds it, and it turns. Nobody flies round to the other side for a few hand's breadths: a
 * spot stays the best one for as long as it can still be missed by so much. Metres.
 */
const ENOUGH = 0.05;

/** On the bridge there is not much room. The best spot is the one where you can be off by the most. */
const onBank = (world: World, { body }: Drum, bank: Bank, last?: Stand): Stand => {
  const own = toBridge(body.p.x, body.p.z);
  const l = world.define(LOADS, REEL);
  const eye = eyeOf(vec3(), l, body);
  const { hook = vec3(), keepOff } = world.define(AIRFRAMES, 'heron');
  const [from, to] = BLOCKED[bank];
  /** How far off one can be there, on either side of the road and any way along it, looking this way. Metres. */
  const room = (x: number, z: number, turn: number): number => {
    const at = onRoad(x, z, turn);
    const way = turn === 0 ? 1 : -1;
    const [nose, tail] = [z - way * NOSE, z + way * TAIL];
    const stone = Math.abs(z) - Math.abs(BREAKS[bank]) - SKIDS;
    if (stone < 0.4 || (Math.min(nose, tail) < to && Math.max(nose, tail) > from)) return -Infinity;
    const hangs = fromSite(at, hook.x, hook.z);
    const line = l.line - KNOT - dist3(eye, vec3(hangs.x, ROAD + 1.75 + hook.y, hangs.z));
    const hull = Math.min(
      ...keepOff.map((k) =>
        gapTo({ ...fromSite(at, 0, k.z), heading: at.heading, wide: k.wide, long: k.long }, body.p),
      ),
    );
    return Math.min(line, hull - BETWEEN, ROOM - HULL - Math.abs(x) + 0.5, stone);
  };
  const turns = [0, 180] as const;
  const was = last?.heading === undefined ? undefined : toBridge(last.x, last.z);
  const way = turns.find((turn) => last?.heading === onRoad(0, 0, turn).heading);
  if (last && was && way !== undefined && room(was.x, was.z, way) >= ENOUGH) return last;
  let best: Stand = { ...inBridge(own.x > 0 ? -1.3 : 1.3, own.z + 5), y: ROAD };
  let most = -Infinity;
  for (const turn of turns)
    for (let x = -1.8; x <= 1.81; x += 0.2)
      for (let z = own.z - 7; z <= own.z + 7; z += 0.25) {
        const all = room(x, z, turn);
        if (all > most) [best, most] = [onRoad(x, z, turn), all];
      }
  return best;
};

/** On open ground, on whichever side of it that is flat and free. */
const onLand = (world: World, { body: { p } }: Drum): Stand => {
  const ground = world.use(Ground);
  const pad = world.define(PLACES, HOME);
  let best: Stand = p;
  let least = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = pad.heading + Math.PI / 2 + (i / 12) * 2 * Math.PI;
    const at = { x: p.x + Math.sin(a) * 4.7, z: p.z - Math.cos(a) * 4.7 };
    const slope = Math.abs(ground.height(at.x, at.z, p.y + 2) - p.y) / 4.7;
    const tree = ground.trees(at.x, at.z, 12).reduce((n, t) => n + smoothstep(11, 6, far(t, at)), 0);
    // In the camp it is the side with the pad.
    const cost = slope * 4 + tree * 3 + (inCamp(world, p) ? far(at, pad) * 0.2 : i * 0.001);
    if (cost < least) [best, least] = [at, cost];
  }
  return best;
};

const found = new WeakMap<World, { readonly x: number; readonly z: number; readonly stand: Stand }>();
/** Where to land to get at the drum, for as long as it stands where it is. */
export const besideDrum = (world: World): Stand | undefined => {
  const d = drumOf(world);
  if (!d) return undefined;
  const { x, z } = d.body.p;
  const last = found.get(world);
  if (last && Math.hypot(last.x - x, last.z - z) < 0.15) return last.stand;
  const pad = world.define(PLACES, HOME);
  const table = standAt(pad, TABLE);
  const bank = bankOf(d);
  const stand = bank
    ? onBank(world, d, bank, last?.stand)
    : far(table, d.body.p) < 1
      ? hop(world)
      : onLand(world, d);
  found.set(world, { x, z, stand });
  return stand;
};
const hop = (world: World): Stand => {
  const { x, z } = standAt(world.define(PLACES, HOME), HOP);
  return { x, z };
};

/** Which way somebody looks who is after the end of the wire, and where they stand for it: beside the drum. */
export const besideEnd = (world: World, { body }: Drum, from: Point): Point & { heading: number } => {
  const { x, y, z } = body.p;
  const heading = quatToHeading(body.q);
  let best: Point = body.p;
  let least = Infinity;
  for (const [dx, dz] of [
    [0.92, -0.1],
    [-0.92, -0.1],
    [0.1, 1.12],
    [-0.1, -1.12],
  ] as const) {
    const at = fromSite({ x, z, heading }, dx, dz);
    // There may be a parapet on one side of it, or nothing at all. And one does not go to and fro.
    const cost = far(at, from) * 0.2 + (footing(world, { ...at, y }, 0.35) ? 0 : 20) + (dz === -0.1 ? 0 : 3);
    if (cost < least) [best, least] = [at, cost];
  }
  return { ...best, heading: toward(best, body.p) };
};

/** Where the wire comes off the drum, in the world: over the top and between the cheeks, always towards the same side. */
const GUIDE: Readonly<Vec3> = { x: 0, y: 1, z: -0.42 };
export const guideOf = (out: Vec3, { body }: Pick<Drum, 'body'>): Vec3 =>
  add3(out, rotate3(out, body.q, GUIDE), body.p);
