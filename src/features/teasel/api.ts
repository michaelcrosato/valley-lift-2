import { defineState, type World } from '#kernel/index.ts';
import type { Sign } from './mirror.ts';

export { DYES } from './layout.ts';

/** A place by the ferry that has not gone for four years, and that nobody ever mentions. */
export const TEASEL = 'teasel';
/** The girl with the mirror. She is nine, and has been at that window for two years. */
export const NELA = 'nela';

export interface TeaselData {
  /** The time at which you first came down there. Null for as long as you have not. */
  found: number | null;
  /** How often you have. */
  visits: number;
  /** Their cloth is out, on its frames and on the grass. */
  out: boolean;
  /** The time since which they have had half a radio: they hear everybody, and nobody hears them. Null without one. */
  hears: number | null;
  /** What the girl with the mirror sends now, and for how many seconds you could have seen it so far. */
  seen: { sign: Sign; seconds: number };
  /** What has become of their cloth, once nobody was looking. */
  worn: { camp: boolean; sorrel: boolean };
}
export const Teasel = defineState<TeaselData>(
  'teasel',
  () => ({
    ...{ found: null, visits: 0, out: true, hears: null },
    seen: { sign: 'S', seconds: 0 },
    worn: { camp: false, sorrel: false },
  }),
  {
    version: 2,
    migrate: (old) => ({
      ...(old as TeaselData),
      hears: null,
      seen: { sign: 'S', seconds: 0 },
      worn: { camp: false, sorrel: false },
    }),
  },
);

/** Condition: you have been there, so it has a name. */
export const found = (world: World): boolean => world.state(Teasel).found !== null;
/** Condition: they have had half a radio for so many seconds. */
export const hears =
  (ago = 0) =>
  (world: World): boolean =>
    world.time - (world.state(Teasel).hears ?? Infinity) >= ago;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** You have come down on the green of a place that is on no map. */
    'teasel:found': Record<string, never>;
  }
}
