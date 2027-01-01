import { defineState, type Entity, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import type { Point } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';

/** Four drums of lamp oil in a net, as assets/places/slung.py ties it, and what a town has of it in its cellars. */
export const OIL = 'oil';
/** The job: out of the camp and into the middle of Sorrel with it. */
export const LIGHT = 'oil-sorrel';
/** Where it goes. */
export const TOWN = 'sorrel';
/** So many drums are in the net, with so many kilograms of oil in each. */
export const DRUMS = 4;
export const DRUM = 178;

/** The rack along Hedda's wall, in the axes of the town, and from where one sees it, the square and all its streets. */
const RACK = { x: -4.6, z: 31.1, turn: -8 } as const;
const LOOKS = { x: 0.6, z: 24.2, turn: 0 } as const;
/**
 * The rack in its own axes, from assets/places/oil.py: the first drum lies so far along it, and the next ones so much nearer.
 * Its rails begin there, a ramp goes up to them from so far before it, and they are so high.
 */
export const RAILS = { first: 0.94, apart: 0.625, from: -1.62, ramp: -2.17, high: 0.15 } as const;
export const rackAt = (world: World): Point & { heading: number } =>
  standAt(world.define(PLACES, TOWN), RACK);
export const looksFrom = (world: World): Point => {
  const { x, z } = standAt(world.define(PLACES, TOWN), LOOKS);
  return { x, z };
};
/** The middle of the drum that lies there as so many-th, or a spot so far beside that, in the axes of the rack. */
export const berth = (world: World, i: number, x = 0, z = 0): Point =>
  fromSite(rackAt(world), x, RAILS.first - i * RAILS.apart + z);

/**
 * What somebody in the town does with the drums. They come once the wind has gone, and one of them unties the net. Then each
 * fetches one after the other: goes up to it, tips it over, goes round behind it, and rolls it to the rack. In the end
 * somebody gathers up the net and puts it away.
 */
export type Does = 'comes' | 'unties' | 'waits' | 'goes' | 'tips' | 'rounds' | 'rolls' | 'gathers' | 'stows';
export interface Hand {
  does: Does;
  since: number;
  /** The drum they are at. */
  drum: number | null;
}

/** A drum between the net and its place in the rack. */
export interface Rolling {
  readonly drum: number;
  /** Where it stood, and its way from where it comes to lie: over the cobbles, and up into the rack. */
  readonly stood: Point;
  readonly way: readonly Point[];
  /** How far it was turned about its own length when it stood there, radians. */
  readonly turned: number;
  /** Which place in the rack is its. */
  readonly place: number;
  /** From 0, upright, to 1, on its side. */
  lies: number;
  /** Metres it has rolled, and how fast it does, m/s. */
  at: number;
  pace: number;
  /** Nobody is behind it any more. It rolls the last bit by itself. */
  free: boolean;
}

export interface OilData {
  /** The net with the drums: the one for the next job, or the one that was brought last. */
  net: Entity | null;
  /**
   * It is down in the town. Those `left` still stand on it, the next one first, besides the `empty` ones that have run out.
   * It is `over` when everybody has gone home.
   */
  unload: { open: boolean; left: number[]; readonly empty: readonly number[]; over?: true } | null;
  /** Who is at work on it. */
  crew: Record<string, Hand>;
  rolls: Rolling[];
  /** What lies in the rack, from its far end on: which drum that was, and how far it has turned. */
  rack: { readonly drum: number; readonly turned: number }[];
  /** Somebody has built the rack. */
  built: boolean;
  /** Hedda's tablecloth lies where the net is to come down. */
  cloth: boolean;
}
export const Oil = defineState<OilData>('oil', () => ({
  net: null,
  unload: null,
  crew: {},
  rolls: [],
  rack: [],
  built: false,
  cloth: false,
}));

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The net stands in the town, with so many drums that have not run out, so many metres from the middle of the cloth. */
    'oil:set': { drums: number; off: number };
    /** Somebody has untied it. */
    'oil:open': { who: string };
    /** A drum has rolled into its place in the rack. So many lie there now. */
    'oil:racked': { count: number };
    /** The net has been put away. */
    'oil:done': { drums: number };
  }
}
