import { defineState, type Entity, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';

/**
 * Where the loaf is that is meant for Dagny: nowhere yet, in the arms of whoever brings it to your helicopter, on the
 * empty seat beside you, in her own arms, or on the table beside her radio.
 */
export type Whereabouts = 'none' | 'comes' | 'aboard' | 'taken' | 'table';

export interface LoafData {
  at: Whereabouts;
  /** The craft it lies in, or did until a moment ago. */
  craft: Entity | null;
  /** Since when it has been getting cold, in hours like `hoursAt`. */
  since: number;
  /** How many hours old it was when Dagny got it. */
  old: number;
  /** When there was one last, in the same hours. */
  last: number;
  /** The door they go to: -1 is the one on the left, beside the empty seat. */
  side: -1 | 1;
  /** World time until which it stays open behind whoever reached in. */
  shuts: number;
  /** World time until which whoever was at the door stands beside it and looks at you. */
  stays: number;
  /** World time since when somebody stands at the edge of the pad with it, while you are still in the air. */
  waits: number;
}
export const Loaf = defineState<LoafData>('loaf', () => ({
  at: 'none',
  craft: null,
  since: 0,
  old: 0,
  last: -1000,
  side: -1,
  shuts: 0,
  stays: 0,
  waits: 0,
}));

/** Two kilos of bread are still warm in the middle after so many hours. Straight home takes a little less. */
export const WARM = 1.05;

/** Somebody is on the way to a door with it or for it, or stands beside it and looks at you. */
export const atDoor = (s: Readonly<LoafData>, now: number): boolean =>
  s.at === 'comes' || s.at === 'aboard' || now < s.stays;
/** Condition: somebody has stood there with it for so many seconds, and looks up at you. */
export const waiting =
  (seconds: number) =>
  (world: World): boolean => {
    const { at, waits } = world.state(Loaf);
    return at === 'comes' && waits > 0 && world.time - waits > seconds;
  };
/** Condition: one of them lies on the table in the camp, and nobody has finished it yet. */
export const bread = (world: World): boolean => world.hasState(Loaf) && world.state(Loaf).at === 'table';
/** Hours since it was brought to her table. */
export const eatenFor = (world: World): number => hoursAt(world) - world.state(Loaf).last;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has set off for your helicopter with one, and you stand there. */
    'loaf:comes': { who: string };
    /** Somebody has put it into your helicopter. */
    'loaf:given': { craft: Entity };
    /** You have left without it. */
    'loaf:missed': { who: string };
    /** Dagny has it, so many hours after it was given to you. */
    'loaf:taken': { hours: number };
    /** It lies on her table. So many hours old it was when she got it. */
    'loaf:set': { hours: number };
    /** It was in your helicopter when that broke. */
    'loaf:lost': { craft: Entity };
  }
}
