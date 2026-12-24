import { defineState, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { showersOn } from './plan.ts';
import { rainFrom, rainOf, type Rain, type Shower } from './shower.ts';

export { rainOf } from './shower.ts';
export type { Rain, Shower } from './shower.ts';
export { showersOn, spotIn } from './plan.ts';

export interface ShowersData {
  /** Those somebody asked for, besides the ones a day has anyway. */
  own: Shower[];
  /** None comes by itself, as somebody wants to be left in peace by the weather. For tools and tests. */
  none: boolean;
  /** The ones there are now, hardest first. */
  now: Rain[];
}
export const Showers = defineState<ShowersData>('showers', () => ({ own: [], none: false, now: [] }));

/** How many there can be at once. The shaders have room for as many. */
export const MOST = 3;

/** All that rain somewhere at an hour, hardest first. */
export const rainsAt = (world: World, hours: number): Rain[] => {
  const { own, none } = world.state(Showers);
  const day = Math.floor(hours / 24) + 1;
  // Yesterday's may not be over yet.
  const planned = none ? [] : [...showersOn(day - 1, world.seed), ...showersOn(day, world.seed)];
  const list: Rain[] = [];
  for (const s of [...planned, ...own]) {
    const r = rainFrom(s, hours);
    if (r) list.push(r);
  }
  return list.sort((a, b) => b.hard - a.hard).slice(0, MOST);
};

/** How hard it rains on a spot, 0 to 1. */
export const rainAt = (world: World, x: number, z: number): number => {
  let most = 0;
  for (const r of world.state(Showers).now) most = Math.max(most, rainOf(r, x, z));
  return most;
};

/** Hours in which wet ground dries to a third, and how far back it is worth looking. */
const DRIES = 0.55;
export const BACK = 1.5;
const LOOKS = 12;
/** What has rained lately, and how much of it is still there. */
export interface Fallen {
  readonly rain: Rain;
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
  wetBy(lately(world, now), x, z);

declare module '#kernel/events.ts' {
  interface GameCommands {
    /** Lets one more shower come. For jobs, tools and tests. */
    'showers:add': Shower;
    /** Whether showers come by themselves. */
    'showers:none': { none: boolean };
  }
}
