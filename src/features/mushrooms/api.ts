import { defineState, type World } from '#kernel/index.ts';
import type { Way } from '#features/crew/api.ts';
import { dayOf } from '#features/clock/api.ts';

/** Hedda's mother. She knows where the mushrooms are, and nobody else does. */
export const SHE = 'ottilie';
/** The job, and whoever she has to do with while she is out. */
export const SEARCH = 'mushrooms';

/** Where she waits: under a tree at the edge of a wood, with a meadow before her that is big enough to come down on. */
export interface Nook {
  readonly tree: { readonly x: number; readonly z: number; readonly trunk: number };
  readonly stands: { readonly x: number; readonly z: number; readonly heading: number };
  readonly field: { readonly x: number; readonly z: number };
}
/** She is somewhere in there, as far as anybody knows. */
export interface Circle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

export interface Outing {
  readonly day: number;
  readonly nook: Nook;
  /** What is known about where she went, from the little that it is at first to the little that is left to look at. */
  readonly circles: readonly Circle[];
  /** Which of these holds by now. */
  known: number;
  /** For how many seconds somebody has looked for her. */
  looked: number;
  /** For how many seconds one could have seen her just now. */
  seen: number;
  found: boolean;
  /** When she knocks next, and which blow of the three that is. Null while there is too much noise, or nobody to hear it. */
  knock: { readonly next: number; readonly blow: number } | null;
  /** Nobody comes for her from the air any more, so somebody walks up with a lantern. */
  walks: boolean;
}

/** She is back, and her daughter has a word with her beside the stall. */
export interface Welcome {
  readonly since: number;
  /** They had been afraid for her. */
  readonly hugs: boolean;
}

export interface MushroomsData {
  out: Outing | null;
  back: Welcome | null;
  /** How often she has been flown home, and the day on which she last went out. */
  trips: number;
  last: number;
  /** On which days you kept it to yourself where that was. The morning after there is something for you at the camp. */
  kept: number[];
  /** And on which ones you told. */
  told: number[];
}
export const Mushrooms = defineState<MushroomsData>('mushrooms', () => ({
  out: null,
  back: null,
  trips: 0,
  last: 0,
  kept: [],
  told: [],
}));

/** How many strings of dried mushrooms hang at the camp. */
export const strings = (world: World): number =>
  world.state(Mushrooms).kept.filter((day) => day < dayOf(world)).length;

/** Of eight, clockwise from north. */
export type Side = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
/** What somebody has remembered about it. */
export type Hint =
  | { readonly about: 'side'; readonly side: Side }
  | { readonly about: 'hill'; readonly hill: 'up' | 'down' | 'level' }
  | { readonly about: 'spot' };

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** She has gone up into the woods by herself. */
    'mushrooms:out': { day: number };
    /** The circle on the chart gets smaller. */
    'mushrooms:hint': { hint: Hint };
    /** One sees her. `way` is where she is from the seat of the pilot, and with a lookout aboard it is him who sees her. */
    'mushrooms:found': { way: Way; lookout: boolean; dark: boolean };
    /** She stands on the pad of Sorrel again, and so much of her mushrooms is still mushrooms, 0 to 1. */
    'mushrooms:back': { whole: number };
  }
}
