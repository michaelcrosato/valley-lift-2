import { defineComponent, defineState, type Entity } from '#kernel/index.ts';
import type { Paint } from './dyes.ts';
import type { Side } from './hull.ts';

export { colourOf, kindOf, PAINTS, TUB, type Paint } from './dyes.ts';

/** Paint that went over the rim, and dried where it lay: on the floor of a cabin, in the axes of the craft. */
export interface Stain {
  readonly paint: Paint;
  readonly x: number;
  readonly z: number;
  /** Metres. */
  readonly r: number;
  readonly turn: number;
}
export const Stains = defineComponent<{ list: Stain[] }>('paint.stains');

/** Somebody paints a helicopter. */
export interface Painting {
  readonly craft: Entity;
  /** Out of which tub. */
  readonly tub: number;
  readonly paint: Paint;
  /** How far back what is in there goes, on either side, 0 to 1. */
  readonly left: number;
  readonly right: number;
  /** Where they stand, or are on their way to. */
  side: Side;
  /** They are there, and not on their way. */
  there: boolean;
  /** The hour of the clock when this was last looked at. */
  at: number;
}

export interface PaintData {
  job: Painting | null;
  /** The last tub that somebody has taken a brush to. */
  tub: number | null;
  /** How often a helicopter has got a new look, and when that was. Nobody says twice what they think of one. */
  changes: number;
  since: number;
}
export const Painted = defineState<PaintData>(
  'paint',
  () => ({ job: null, tub: null, changes: 0, since: 0 }),
  {
    version: 1,
  },
);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** A tub has come home. What is `left` in it is 0 to 1. */
    'paint:home': { paint: Paint; left: number };
    /** Somebody goes up to a helicopter with a pot and a brush, `again` if they have had some out of this tub before. */
    'paint:begin': { craft: Entity; paint: Paint; again: boolean };
    /** They were at it, and it has begun to rain. */
    'paint:rain': { craft: Entity };
    /** They put the brush away. So far back it goes on either side now. */
    'paint:done': { craft: Entity; paint: Paint; left: number; right: number };
  }
}
