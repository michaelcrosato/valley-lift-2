import { defineService, type Entity, type World } from '#kernel/index.ts';
import type { Fold } from '#world/flocks.ts';
import type { Flock } from './flock.ts';

/**
 * The flocks near the player. They are not saved: nothing depends on them, and whoever comes back finds them grazing.
 */
export interface FlocksService {
  /** All of them in the valley. */
  readonly folds: readonly Fold[];
  /** Those near enough to be seen, by their number. */
  readonly near: Map<number, Flock>;
  /** World time of their last step. */
  at: number;
}
/** Seconds between two steps. Nobody sees sheep think. */
export const STEP = 0.1;
export const Flocks = defineService<FlocksService>('sheep.flocks');

/** The middle of a flock. */
export const middleOf = ({ sheep }: Flock): { readonly x: number; readonly z: number } => ({
  x: sheep.reduce((a, s) => a + s.x, 0) / sheep.length,
  z: sheep.reduce((a, s) => a + s.z, 0) / sheep.length,
});

/** How many metres to the nearest sheep, or Infinity. */
export const sheepNear = (world: World, x: number, z: number): number => {
  let least = Infinity;
  for (const f of world.use(Flocks).near.values())
    for (const s of f.sheep) least = Math.min(least, Math.hypot(s.x - x, s.z - z));
  return least;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** A flock runs from a helicopter. */
    'sheep:bolt': { craft: Entity; flock: number; count: number; x: number; z: number };
  }
}
