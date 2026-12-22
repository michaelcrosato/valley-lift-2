import { defineState, type Entity } from '#kernel/index.ts';

export const Narrows = defineState<{ inside: boolean }>('narrows', () => ({ inside: false }));

declare module '#kernel/events.ts' {
  interface GameEvents {
    'narrows:in': { craft: Entity };
    'narrows:out': { craft: Entity };
  }
}
