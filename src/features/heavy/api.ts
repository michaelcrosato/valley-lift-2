import { defineState, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';

/** Four crates of flour for Oleg, and the most the helicopter has ever lifted. */
export const HEAVY = 'heavy.flour';

/** Whether it has got away from the camp with all of it aboard. Until then it is still taking its run-up. */
export const Heavy = defineState<{ away: boolean }>('heavy', () => ({ away: false }));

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
