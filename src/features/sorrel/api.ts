import { defineRegistry, type World } from '#kernel/index.ts';
import type { Spot } from '#features/places/api.ts';
import boards from './boards.json' with { type: 'json' };

/**
 * The windows that were boarded up when the glass went, in the order in which they can get some. In the village's own
 * axes, each in the middle of its opening, on the face of the wall, looking out. Upstairs at the baker's there are some
 * more that stay as they are.
 */
export const BOARDED: readonly Pick<Spot, 'x' | 'z' | 'turn'>[] = boards.glazed;
export const STAYS: number = boards.wood.length;

/** How many of them have their boards off by now, and how many have glass in. Without an entry they stay boarded up. */
export interface Glazing {
  readonly off: number;
  readonly glass: number;
}
export const GLAZING = defineRegistry<(world: World) => Glazing>('sorrel.glazing');

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody rings the bell in the tower, so many strokes. */
    'sorrel:rings': { strokes: number };
  }
}
