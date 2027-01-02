import { defineState, type World } from '#kernel/index.ts';

/** A summer pasture on a shelf above the east end of the valley, and the woman who spends the summer there with the cows. */
export const ARNICA = 'arnica';
export const RUNA = 'runa';
/** What people bring her once they have heard her horn. */
export const BASKET = 'arnica.basket';

export interface ArnicaData {
  /** The horn sounds since then, so many times, and was last heard on this evening or morning: days, in halves. */
  blows: { since: number; calls: number } | null;
  last: number;
  /** Nobody lives up there any more. She went down with the last of them. */
  closed: boolean;
}
export const Arnica = defineState<ArnicaData>('arnica', () => ({ blows: null, last: 0, closed: false }));

/** Condition: somebody still lives up there. */
export const open = (world: World): boolean => !world.state(Arnica).closed;

/** Seconds from one call to the next, and how long one is. */
export const CALL = { every: 8.5, long: 6.2 } as const;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Two long notes for good night, so many calls. The mouth of the horn is there. */
    'arnica:horn': { calls: number; x: number; y: number; z: number };
  }
}
