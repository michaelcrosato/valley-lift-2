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
const LANDS = 9.5;
/** Along the road from one to the other: the rotor should not blow his fire out. */
const APART = 23;
/** Blades have to stay that far away from the wires. From the middle of the helicopter. */
const WIRE = 12.3;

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

/** Beside the road, as close as possible to a spot on it, on the side where there are no poles. */
export const campNear = (world: World, near: number, side: number): Camp => {
  const beside = (s: number, off: number): Camp['land'] => {
    const { x, z, heading } = roadAt(s, off * side);
    return { x, z, heading };
  };
  const fits = (s: number): Camp | undefined => {
    const at = beside(s, OFF);
    if (!open(world, at, ROOM, 0.15)) return undefined;
    for (const way of [-1, 1])
      for (const off of [0.6, 3, 6, 9]) {
        const land = beside(s + way * APART, off);
        const wire = wiresNear(world, land.x, land.z);
        if ((wire && wire.away < WIRE) || !open(world, land, LANDS, 0.13)) continue;
        const cart: Beside = { s: s - way * 1.5, off: CART * side };
        return { x: at.x, z: at.z, heading: at.heading - (side * Math.PI) / 2, cart, land };
      }
    return undefined;
  };
  // The cart needs a few metres to get to the side of the road.
  for (let away = 12; away < 700; away += 6)
    for (const s of [near + away, near - away]) {
      const camp = s > APART + 6 ? fits(s) : undefined;
      if (camp) return camp;
    }
  // There is always the road.
  const { x, z, heading } = roadAt(near, OFF * side);
  const land = beside(near + APART, 0);
  return { x, z, heading: heading - (side * Math.PI) / 2, cart: { s: near, off: CART * side }, land };
};
