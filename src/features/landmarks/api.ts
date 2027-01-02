import { defineRegistry, defineState, type Entity, type World } from '#kernel/index.ts';

/** Somewhere a pilot would notice on the way: a bridge, a bend in the river, a town coming up. */
export interface Landmark {
  /** Message id, if it has a name people use. */
  readonly name?: string;
  readonly x: number;
  readonly z: number;
  /** Metres around it that count as being there. */
  readonly radius: number;
  /** Passing over it higher than this above the sea does not count. */
  readonly below?: number;
}
export const LANDMARKS = defineRegistry<Landmark>('landmarks');

/** The ones the player is at now. */
export const Here = defineState<string[]>('landmarks', () => []);

export const isAt = (world: World, landmark: string): boolean => world.state(Here).includes(landmark);

declare module '#kernel/events.ts' {
  interface GameEvents {
    'landmark:in': { id: string; craft: Entity };
    'landmark:out': { id: string; craft: Entity };
  }
}
