import { headingToQuat, type World } from '#kernel/index.ts';
import { eachNear } from '#world/farm.ts';
import { fromSite } from '#world/site.ts';
import { Countryside } from '#features/countryside/api.ts';
import { Ground, type Standing } from '#features/ground/api.ts';
import type { Point, Wall } from '#features/people/api.ts';
import { wiresNear } from '#features/telegraph/api.ts';
import type { Beside, Camp, Hearth, LinesideData } from './api.ts';
import { roadAt } from './road.ts';

/** From the middle of the road to the middle of the lean-to, and to the cart beside it. */
const OFF = 8.4;
const CART = 1.9;
/** So much level and empty ground his camp takes, and a helicopter. Metres around the middle. */
const ROOM = 3;
const LANDS = 11;
/** Along the road from one to the other: the rotor should not blow his fire out. */
const APART = 23;
/** Blades have to stay that far away from the wires, and from the trees. From the middle of the helicopter. */
const WIRE = 12.3;
const TREES = 14;
/**
 * And it needs a way in. Of so many directions all around, over so many metres, at least some have to be open: as wide as
 * the blades, and with nothing on the way that stands up more steeply than this.
 */
const WAYS = { all: 24, least: 8, long: 130, wide: 9.5, steep: 0.3 } as const;
/** So far he walks in the evening for a place where one can land. */
const WALKS = 260;

/** In the axes of the camp: his stool, how he turns on it, and where he stands before he sits down. */
export const SEAT = { x: 0.95, z: -1.25 } as const;
export const TURNED = -0.5;
export const BEFORE = { x: 0.75, z: -1.62 } as const;
/** The fire, and where he kneels to light it. */
export const FIRE = { x: 0.1, z: -2.5 } as const;
export const LIGHTS = { x: -0.15, z: -1.86 } as const;
/** Where he stands to put the lean-to up. */
export const PITCHES = { x: -1.6, z: -1.1 } as const;
/** Where he crawls in. */
export const BED = { x: -0.2, z: -0.7 } as const;
export const inCamp = (camp: Camp, at: { readonly x: number; readonly z: number }): Point =>
  fromSite(camp, at.x, at.z);
export const hearthOf = (camp: Camp): Hearth => ({ ...inCamp(camp, FIRE), heading: camp.heading + 0.4 });

/** What people walk round there, and what a helicopter hits. */
export const campWalls = ({ camp, pitched, hearth }: LinesideData): Wall[] => [
  ...(hearth ? [{ ...hearth, wide: 0.95, long: 0.95 }] : []),
  ...(camp && pitched ? [{ ...fromSite(camp, 0, 0.3), heading: camp.heading, wide: 2.6, long: 1.8 }] : []),
];
export const campSolid = (world: World, camp: Camp): Standing => {
  const at = fromSite(camp, 0, 0.1);
  const y = world.use(Ground).height(at.x, at.z);
  return {
    key: `lineside-camp ${camp.x.toFixed(1)} ${camp.z.toFixed(1)}`,
    kind: 'prop',
    shapes: ({ ColliderDesc }) => [
      ColliderDesc.cuboid(1.3, 0.6, 0.7)
        .setTranslation(at.x, y + 0.6, at.z)
        .setRotation(headingToQuat(camp.heading)),
    ],
  };
};

/** In how many directions a helicopter could get out of there, or in. */
const ways = (world: World, { x, z }: Point): number => {
  const ground = world.use(Ground);
  const y = ground.height(x, z);
  const trees = ground.trees(x, z, WAYS.long);
  let n = 0;
  for (let k = 0; k < WAYS.all; k++) {
    const turn = (k / WAYS.all) * 2 * Math.PI;
    const [dx, dz] = [Math.sin(turn), -Math.cos(turn)];
    const shut = trees.some((t) => {
      const along = (t.x - x) * dx + (t.z - z) * dz;
      const aside = Math.abs((t.x - x) * dz - (t.z - z) * dx);
      return along > 0 && aside < WAYS.wide && t.y + t.height - y > along * WAYS.steep;
    });
    const slope = (d: number): number => (ground.height(x + dx * d, z + dz * d) - y) / d;
    if (!shut && [15, 30, 60, 90, WAYS.long].every((d) => slope(d) < WAYS.steep)) n++;
  }
  return n;
};

/** Whether the ground is that level and empty. */
const open = (world: World, { x, z }: Point, room: number, slope: number): boolean => {
  const ground = world.use(Ground);
  const y = ground.height(x, z);
  const water = ground.water(x, z);
  if (water !== undefined && water > y - 0.6) return false;
  for (let k = 0; k < 8; k++)
    for (const r of [0.45, 1]) {
      const [i, j] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
      const far = r * Math.min(room, 5.5);
      if (Math.abs(ground.height(x + i * far, z + j * far) - y) > far * slope) return false;
    }
  if (ground.trees(x, z, room).length > 0) return false;
  let free = true;
  eachNear(world.use(Countryside).farm, x, z, room, (t, o) => {
    if (Math.hypot(t[o]! - x, t[o + 2]! - z) < room + 0.6) free = false;
  });
  return free;
};

/**
 * Beside the road, on the side where there are no poles: in the nearest clearing where a helicopter can come down, or if
 * that is too far, as close as possible to a spot on the road.
 */
export const campNear = (world: World, near: number, side: number): Camp => {
  const beside = (s: number, off: number): NonNullable<Camp['land']> => {
    const { x, z, heading } = roadAt(s, off * side);
    return { x, z, heading };
  };
  const landing = (s: number): Camp['land'] => {
    for (const off of [0.6, 3, 6, 9]) {
      const land = beside(s, off);
      const wire = wiresNear(world, land.x, land.z);
      if ((wire && wire.away < WIRE) || world.use(Ground).trees(land.x, land.z, TREES).length > 0) continue;
      if (open(world, land, LANDS, 0.13) && ways(world, land) >= WAYS.least) return land;
    }
    return null;
  };
  const camp = (s: number, way: number, land: Camp['land']): Camp => {
    const { x, z, heading } = beside(s, OFF);
    const cart: Beside = { s: s - way * 1.5, off: CART * side };
    return { x, z, heading: heading - (side * Math.PI) / 2, cart, land };
  };
  let nearest: Camp | undefined;
  // The cart needs a few metres to get to the side of the road.
  for (let away = 12; away < (nearest ? WALKS : 700); away += 6)
    for (const s of [near + away, near - away]) {
      if (s < APART + 6 || !open(world, beside(s, OFF), ROOM, 0.15)) continue;
      nearest ??= camp(s, 1, null);
      for (const way of [-1, 1]) {
        const land = away < WALKS ? landing(s + way * APART) : null;
        if (land) return camp(s, way, land);
      }
    }
  // There is always the road.
  return nearest ?? camp(near, 0, null);
};
