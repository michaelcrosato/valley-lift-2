import { defineState, type Entity } from '#kernel/index.ts';

/** What a helicopter costs that has to be put together again from nothing, cr. Less for less. */
export const PRICE = 140;
/** Whole enough. Nobody walks across the pad for less. */
export const FINE = 0.985;

/** Somebody at work on a helicopter. */
export interface Job {
  readonly craft: Entity;
  readonly who: string;
  /** How it was when they began. */
  readonly was: number;
  /** Which panel they are at, and how many blows it still gets. */
  panel: number;
  blows: number;
  /** World time of the next one. */
  next: number;
}

/** Mending: a place with somebody who can, a helicopter that needs it, and an engine that is off. */
export const Mend = defineState<{ job: Job | null }>('mend', () => ({ job: null }));

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has put down what they were doing and is on their way with a hammer. */
    'mend:begin': { craft: Entity; who: string; condition: number };
    /** A blow of the hammer. */
    'mend:blow': { craft: Entity; x: number; y: number; z: number };
    /** They are done with it, or the engine was started over their head. */
    'mend:end': { craft: Entity; who: string; whole: boolean; mended: number; cost: number };
  }
}
