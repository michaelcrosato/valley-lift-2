import { defineState, type World } from '#kernel/index.ts';

/** A place by the ferry that has not gone for four years, and that nobody ever mentions. */
export const TEASEL = 'teasel';

export interface TeaselData {
  /** The time at which you first came down there. Null for as long as you have not. */
  found: number | null;
  /** How often you have. */
  visits: number;
  /** Their cloth is out, on its frames and on the grass. */
  out: boolean;
}
export const Teasel = defineState<TeaselData>('teasel', () => ({ found: null, visits: 0, out: true }));

/** Condition: you have been there, so it has a name. */
export const found = (world: World): boolean => world.state(Teasel).found !== null;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** You have come down on the green of a place that is on no map. */
    'teasel:found': Record<string, never>;
  }
}
