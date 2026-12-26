import { defineState, type World } from '#kernel/index.ts';

/**
 * The war cut the valley to pieces, and each place is alone until somebody flies a radio to it. From then on it is on the
 * net: it can call for help, and it hears everybody else.
 */
export const Net = defineState<{ on: string[] }>('net', () => ({ on: [] }));

/** Condition: this place can be heard. */
export const onNet =
  (place: string) =>
  (world: World): boolean =>
    world.state(Net).on.includes(place);

/** Puts a place on the air. */
export const joinNet = (world: World, place: string): void => {
  const { on } = world.state(Net);
  if (on.includes(place)) return;
  on.push(place);
  world.emit('net:joined', { place });
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somewhere that was silent can be heard. */
    'net:joined': { place: string };
  }
}
