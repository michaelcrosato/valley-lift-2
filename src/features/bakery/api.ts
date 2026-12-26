import { defineState, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { BAKES, heat } from './oven.ts';

/** What the first in line is doing: still on their way to the counter, talking, or being handed a loaf. */
export type Deal = 'waits' | 'talks' | 'takes';

export interface BakeryData {
  /** The last batch: when its fire was lit, in hours like `hoursAt`, and how much flour is in it, kg. */
  batch: { readonly lit: number; readonly kg: number } | null;
  /** When they heard that there is flour again after a long time without, in the same hours. They come at once. */
  news: number | null;
  /** It is out of the oven, and so many loaves of it are still there. */
  out: boolean;
  loaves: number;
  /** The shutters are open, and somebody sells. */
  open: boolean;
  /** Who stands in line. The first is at the counter, or on the way to it. */
  line: string[];
  /** Who has had theirs of this batch. */
  had: string[];
  deal: Deal;
  /** World time since when that is so. */
  since: number;
  /** The last day on which there was nothing to bake with. */
  bare: number;
}
export const Bakery = defineState<BakeryData>('bakery', () => ({
  batch: null,
  news: null,
  out: false,
  loaves: 0,
  open: false,
  line: [],
  had: [],
  deal: 'waits',
  since: 0,
  bare: 0,
}));

/** How hard the fire burns, 0 to 1. */
export const burns = (world: World): number => {
  const { batch } = world.state(Bakery);
  return batch ? heat(hoursAt(world) - batch.lit) : 0;
};
/** Hours since bread came out of the oven. Infinity if none has, or not yet. */
export const baked = (world: World): number => {
  const { batch, out } = world.state(Bakery);
  return batch && out ? hoursAt(world) - batch.lit - BAKES : Infinity;
};
/** Somebody stands in line for bread, or will in a moment. */
export const queues = (world: World, who: string): boolean => {
  const { open, line, had } = world.state(Bakery);
  return line.includes(who) || (open && !had.includes(who));
};
/** Somebody gives the loaf away that they were just handed. They go and stand in line once more for their own. */
export const givesAway = (world: World, who: string): void => {
  const s = world.state(Bakery);
  s.had = s.had.filter((w) => w !== who);
};
/** Condition: there is smoke over the bakery that one can see from far off. */
export const smokes = (world: World): boolean => world.hasState(Bakery) && burns(world) > 0.3;
/** Condition: people stand there and wait for bread. */
export const queueing = (world: World): boolean =>
  world.hasState(Bakery) && world.state(Bakery).line.length > 1;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The fire is lit. `rare` if there had been none for a long time. */
    'bakery:lit': { kg: number; rare: boolean };
    'bakery:ready': { loaves: number };
    'bakery:sold': { who: string; left: number };
    'bakery:shut': { left: number };
    /** It is a morning on which there is nothing to bake with. */
    'bakery:bare': { day: number };
  }
}
