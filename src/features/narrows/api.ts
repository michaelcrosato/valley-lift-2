import { defineState, type Entity } from '#kernel/index.ts';

/** One helicopter on its way past the bridge, as far as whoever stands guard there is concerned. */
export interface Passing {
  /** Which side of the bridge it came from: -1 is down the river, 1 is up it. */
  readonly from: number;
  seen: boolean;
  /** It is through. */
  past: boolean;
}
export const Guard = defineState<{ passing: Passing | null }>('narrows.guard', () => ({ passing: null }));

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The guard on Six Arch knows it is you, by day or in the `dark`. Once each time you come by. */
    'narrows:seen': { craft: Entity; dark: boolean };
    /** You are past, and nobody up there could tell what that was. `under` the bridge, or over it. */
    'narrows:slipped': { craft: Entity; under: boolean };
  }
}
