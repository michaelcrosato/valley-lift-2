import { defineState, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { rainOf, RAINS } from '#world/weather.ts';
import { showersOn } from './plan.ts';
import { rainFrom, type Falling, type Shower } from './shower.ts';

export type { Falling, Shower } from './shower.ts';
export { showersOn, spotIn } from './plan.ts';

export interface ShowersData {
  /** Those somebody asked for, besides the ones a day has anyway. */
  own: Shower[];
  /** None comes by itself, as somebody wants to be left in peace by the weather. For tools and tests. */
  none: boolean;
  /** The ones there are now, hardest first. */
  now: Falling[];
}
export const Showers = defineState<ShowersData>('showers', () => ({ own: [], none: false, now: [] }));

/** All that rain somewhere at an hour, hardest first. */
export const rainsAt = (world: World, hours: number): Falling[] => {
  const { own, none } = world.state(Showers);
  const day = Math.floor(hours / 24) + 1;
  // Yesterday's may not be over yet.
  const planned = none ? [] : [...showersOn(day - 1, world.seed), ...showersOn(day, world.seed)];
  const list: Falling[] = [];
  for (const s of [...planned, ...own]) {
    const r = rainFrom(s, hours);
    if (r) list.push(r);
  }
  return list.sort((a, b) => b.hard - a.hard).slice(0, RAINS);
};

/** How hard it rains on a spot, 0 to 1. */
export const rainAt = (world: World, x: number, z: number): number => {
  if (!world.hasState(Showers)) return 0;
  let most = 0;
  for (const r of world.state(Showers).now) most = Math.max(most, rainOf(r, x, z));
  return most;
};

/** Condition: it rains at a place, hard enough to talk about. */
export const rainy =
  (place: string, least = 0.3) =>
  (world: World): boolean => {
    const p = world.content(PLACES).get(place);
    return p !== undefined && rainAt(world, p.x, p.z) > least;
  };

/** Hours in which wet ground dries to a third, and how far back it is worth looking. */
const DRIES = 0.55;
export const BACK = 1.5;
const LOOKS = 12;
/** What has rained lately, and how much of it is still there. */
export interface Fallen {
  readonly rain: Falling;
  readonly left: number;
}
export const lately = (world: World, now = hoursAt(world)): Fallen[] => {
  const list: Fallen[] = [];
  for (let i = 0; i <= LOOKS; i++) {
    const ago = (BACK * i) / LOOKS;
    for (const rain of rainsAt(world, now - ago)) list.push({ rain, left: Math.exp(-ago / DRIES) });
  }
  return list;
};
/** How wet that has left a spot, 0 to 1. */
export const wetBy = (fallen: readonly Fallen[], x: number, z: number): number => {
  let wet = 0;
  for (const { rain, left } of fallen) wet = Math.max(wet, Math.min(1, 1.8 * rainOf(rain, x, z)) * left);
  return wet;
};
/** How wet the ground is at a spot, 0 to 1. For many spots at once, ask `lately` only once. */
export const wetAt = (world: World, x: number, z: number, now = hoursAt(world)): number =>
  world.hasState(Showers) ? wetBy(lately(world, now), x, z) : 0;

/** Canvas on poles somewhere in the valley, which keeps the rain off. */
export interface Shelter {
  readonly x: number;
  /** Above the sea, at its front edge, where the water runs off. */
  readonly y: number;
  readonly z: number;
  /** Its front looks this way, compass radians. */
  readonly heading: number;
  readonly wide: number;
  readonly long: number;
}
export const shelters = (world: World): Shelter[] =>
  [...world.content(PLACES).values()].flatMap((p) => {
    const base = world.use(Ground).height(p.x, p.z);
    return (p.roofs ?? []).map((r) => ({
      ...standAt(p, r),
      y: base + r.size[1],
      wide: r.size[0],
      long: r.size[2],
    }));
  });

declare module '#kernel/events.ts' {
  interface GameCommands {
    /** Lets one more shower come. For jobs, tools and tests. */
    'showers:add': Shower;
    /** Whether showers come by themselves. */
    'showers:none': { none: boolean };
  }
}
