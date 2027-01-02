import { defineState, type World } from '#kernel/index.ts';

/**
 * What a place has in its cellars: kilograms of each kind of crate that was ever brought there. Whatever arrives goes in by
 * itself, and stays until somebody uses it up: a baker the flour, a glazier the glass.
 */
export const Stock = defineState<Record<string, Record<string, number>>>('stock', () => ({}));

/** How much of it is there, kg. */
export const inStock = (world: World, place: string, kind: string): number =>
  world.state(Stock)[place]?.[kind] ?? 0;

/** Puts some more in. */
export const putBy = (world: World, place: string, kind: string, kg: number): void => {
  if (kg <= 0) return;
  const of = (world.state(Stock)[place] ??= {});
  of[kind] = (of[kind] ?? 0) + kg;
  world.emit('stock:in', { place, kind, kg });
};

/** Takes out as much as they want, or whatever there is, and says how much that was. */
export const useUp = (world: World, place: string, kind: string, kg: number): number => {
  const has = inStock(world, place, kind);
  const much = Math.min(has, kg);
  if (much <= 0) return 0;
  world.state(Stock)[place]![kind] = has - much;
  if (much === has) world.emit('stock:out', { place, kind });
  return much;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** So much of it has come in. */
    'stock:in': { place: string; kind: string; kg: number };
    /** The last of it has been used. */
    'stock:out': { place: string; kind: string };
  }
}
