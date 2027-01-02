import type { World } from '#kernel/index.ts';
import { FARM_STRIDE } from '#world/farm.ts';
import { fromSite, toSite } from '#world/site.ts';
import { hoursAt } from '#features/clock/api.ts';
import { Countryside, haycocks, nameOf, spoil, thingOf, type Haycock } from '#features/countryside/api.ts';
import type { Point } from '#features/people/api.ts';
import { PLACES, standAt, type Spot } from '#features/places/api.ts';
import { letRain, namedFalling, namedRain, rainAt } from '#features/showers/api.ts';

export const TOWN = 'sorrel';
/** All of this is in the axes of the town, in metres. The haycocks that count stand between these. */
const EDGES = { x: [-34, 105], z: [-103, -62] } as const;
const MIDDLE = { x: 35, z: -82 } as const;
/** Where Hedda’s sheet lies in the grass: as far from the first of them as a rotor reaches. */
export const SHEET = { x: 20, z: -125, turn: 0, wide: 2.16, long: 2.48 } as const;
/** Where to go when somebody needs it. */
export const ASIDE = { x: 20, z: -143, turn: 0 } as const;

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);
export const off = (from: Point, way: number, metres: number): { x: number; z: number } => ({
  x: from.x + Math.sin(way) * metres,
  z: from.z - Math.cos(way) * metres,
});
/** A spot given in the axes of the town, in the world. */
export const spotIn = (world: World, s: Pick<Spot, 'x' | 'z' | 'turn'>): ReturnType<typeof standAt> =>
  standAt(world.define(PLACES, TOWN), s);
export const middle = (world: World): Point => fromSite(world.define(PLACES, TOWN), MIDDLE.x, MIDDLE.z);

export interface Heap extends Haycock {
  readonly name: string;
  /** 1 is as large as they usually are. */
  readonly scale: number;
}
const known = new WeakMap<World, ReadonlyMap<string, Heap>>();
const byName = (world: World): ReadonlyMap<string, Heap> => {
  let all = known.get(world);
  if (!all) {
    const town = world.define(PLACES, TOWN);
    const { things } = world.use(Countryside).farm;
    const { x, z } = middle(world);
    const inside = haycocks(world, x, z, 90).filter((h) => {
      const own = toSite(town, h.x, h.z);
      return own.x > EDGES.x[0] && own.x < EDGES.x[1] && own.z > EDGES.z[0] && own.z < EDGES.z[1];
    });
    all = new Map(
      inside.map((h) => {
        const o = h.i * FARM_STRIDE;
        const name = nameOf(things, o);
        return [name, { ...h, name, scale: things[o + 5]! }];
      }),
    );
    known.set(world, all);
  }
  return all;
};
/** The haycocks of the meadow, those that have come down too. */
export const heaps = (world: World): readonly Heap[] => [...byName(world).values()];
export const heapOf = (world: World, name: string | undefined): Heap | undefined =>
  name === undefined ? undefined : byName(world).get(name);

/** Some of it still hangs there. */
export const stands = (world: World, h: Haycock): boolean => (world.use(Countryside).left[h.i] ?? 0) > 0;
/** It is dry, and nothing is over it. */
export const bare = (world: World, h: Haycock): boolean => {
  const { over, spoilt } = world.use(Countryside);
  return stands(world, h) && over[h.i] === 0 && spoilt[h.i] === 0;
};
/** Those that have something over them, and will be dry tomorrow too. */
export const safe = (world: World): number => {
  const { over, spoilt } = world.use(Countryside);
  return heaps(world).filter((h) => stands(world, h) && over[h.i] !== 0 && spoilt[h.i] === 0).length;
};
/** There is still something to be done for them. */
export const open = (world: World): boolean => heaps(world).some((h) => bare(world, h));

/** So hard has it to rain before it gets into the hay. */
const SOAKS = 0.15;
/** Whatever has nothing over it when the rain comes is spoilt. */
export const soak = (world: World): void => {
  if (!namedFalling(world, RAIN)) return;
  for (const h of heaps(world)) if (bare(world, h) && rainAt(world, h.x, h.z) > SOAKS) spoil(world, h.i);
};

/** The shower that comes down the valley. */
export const RAIN = 'hay';
/** Its middle gathers so far from the meadow, in this direction, compass radians. */
const FAR = 4200;
const WAY = 0.43;
const WIDE = 1000;
/** Share of that from its middle to where the rain begins to matter. */
const EDGE = 0.87;
/** Seconds from your yes until it gets to the hay, and hours from its first drops to its last. */
const COMES = 370;
const LASTS = 6;

/** It gathers up the valley, and stands there. */
export const gather = (world: World): void => {
  const m = middle(world);
  const speed = (FAR - EDGE * WIDE) / COMES;
  letRain(world, {
    name: RAIN,
    from: hoursAt(world),
    lasts: LASTS,
    ...off(m, WAY, FAR),
    vx: -Math.sin(WAY) * speed,
    vz: Math.cos(WAY) * speed,
    wide: WIDE,
    hard: 1,
    waits: null,
  });
};
/** Now it comes. Or it stays where it is, until there is nothing left of it. */
export const setOff = (world: World, comes = true): void => {
  const s = namedRain(world, RAIN);
  if (s?.waits !== null) return;
  letRain(world, { ...s, ...(!comes && { vx: 0, vz: 0 }), waits: hoursAt(world) });
};
/** Metres from its edge to the middle of the meadow, and less than nothing once it is there. */
export const rainGap = (world: World): number | undefined => {
  const r = namedFalling(world, RAIN);
  return r && far(r, middle(world)) - EDGE * r.wide;
};
/** Which way it is from a spot. */
export const rainWay = (world: World, at: Point): number => {
  const r = namedFalling(world, RAIN);
  return r ? toward(at, r) : WAY;
};

/** The planks of the wagon, before the hay that is on it already, in its own axes: right, up, and to the back. */
const PLANKS = { x: 0.1, up: 0.825, z: -1.3 } as const;
/** On the wagon that has lost a wheel. */
export const lookout = (world: World): { x: number; y: number; z: number; heading: number } => {
  const w = thingOf(world, 'wagon-lame');
  if (!w) throw new Error('Sorrel has no wagon');
  const { x, z } = fromSite(w, PLANKS.x * w.scale, PLANKS.z * w.scale);
  return { x, z, y: w.y + PLANKS.up * w.scale, heading: w.heading };
};
