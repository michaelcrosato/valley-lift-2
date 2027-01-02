import { defineState } from '#kernel/index.ts';

/** The job, and where it goes. */
export const HATS = 'hay.hats';
export const MEADOW = 'sorrel-meadow';

/**
 * How it stands with Sorrel’s hay: nothing is going on, you are about to hear of it, they wait for the hats, they put them
 * on, and it is over.
 */
export type Stage = 'quiet' | 'asked' | 'waits' | 'works' | 'over';

/**
 * What somebody in the meadow is doing. They wait by the wagon, come to the door of the helicopter, take hats out, go from
 * one haycock to the next and pull a hat over each. One of them has the sheet to see to: they fetch it, and fold it. When
 * there is nothing left to do they go back to the wagon, and in the end they leave. The lookout looks, and jumps down.
 */
export type Does =
  | 'waits'
  | 'comes'
  | 'takes'
  | 'goes'
  | 'drapes'
  | 'fetches'
  | 'folds'
  | 'done'
  | 'looks'
  | 'jumps'
  | 'leaves';

export interface Hand {
  readonly who: string;
  does: Does;
  since: number;
  /** The haycocks they still have to go to, by the names they are saved under. The first is the next. */
  heaps: string[];
  /** How many hats they have over their shoulder, or that it is the sheet. */
  hats: number;
  sheet: boolean;
}

export interface HayData {
  stage: Stage;
  since: number;
  /** The day on which somebody last set out with the hats. */
  day: number;
  hands: Hand[];
  /** Everybody knows which haycocks are theirs. */
  shared: boolean;
  /** Hats still in the helicopter. */
  aboard: number;
  /** Where the best sheet of the house is. */
  sheet: 'house' | 'grass' | 'shoulder' | 'heap';
  /** They need it, and there is a helicopter on it, or over it. */
  asks: boolean;
}
export const Hay = defineState<HayData>('hay', () => ({
  stage: 'quiet',
  since: 0,
  day: 0,
  hands: [],
  shared: false,
  aboard: 0,
  sheet: 'house',
  asks: false,
}));

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody is on their way to the door of the helicopter for the first of the hats. */
    'hay:begun': Record<string, never>;
    /** The hats are all given out, and there is a haycock left without one. */
    'hay:last': { onSheet: boolean };
    /** There is nothing more to be done for the hay. So many haycocks are safe. */
    'hay:over': { dry: number; all: number };
  }
}
