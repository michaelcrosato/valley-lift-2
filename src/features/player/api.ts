import type { Entity } from '#kernel/index.ts';

/** What it costs to have the wreck dragged home and hammered straight. */
export const RECOVERY = 180;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The player has a machine on the pad, new or put back together. */
    'player:ready': { craft: Entity; again: boolean };
  }
  interface GameCommands {
    /** After a crash: bring it home, for a price. */
    'player:recover': Record<string, never>;
  }
}
