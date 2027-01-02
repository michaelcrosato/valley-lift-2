import { defineState, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';

/** Four crates of flour for Oleg, and the most the helicopter has ever lifted. */
export const HEAVY = 'heavy.flour';

/** What they look like: a model of assets/places/freight.py. */
export const SACKS = 'flour-big';

/** Where Oleg sits on them: which crate, where that stands, which way he looks, and from where one sees him best. */
export interface Seat {
  readonly crate: number;
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly from: { readonly x: number; readonly z: number };
}
export type Rests =
  | { readonly at: 'waits'; readonly since: number }
  | (Seat & { readonly at: 'goes' | 'up' | 'sits' | 'down'; readonly since: number });

export const Heavy = defineState<{
  /** Whether it has got away from the camp with all of it aboard. Until then it is still taking its run-up. */
  away: boolean;
  /** Once it is all there, what Oleg does. */
  rests: Rests | null;
}>('heavy', () => ({ away: false, rests: null }));

/** From this share of what the book allows on, it flies like another machine. */
const MORE = 1.03;

/**
 * Condition: the helicopter you fly is so heavy that it cannot stay up without help from the ground or from its own speed.
 * It hangs a few metres over the grass, and climbs once it moves.
 */
export const heavy = (world: World): boolean => {
  const c = playerCraft(world)?.craft;
  return c?.wrecked === false && c.read.weight > MORE;
};
