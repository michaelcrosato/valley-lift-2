import type { SaveData } from '#kernel/index.ts';
import type { Told } from '#ui/host.ts';

/** Room for three saved games, so that three can share a sofa. The first has its name from when there was only one. */
export const SLOTS = ['auto', 'second', 'third'] as const;
export type Slot = (typeof SLOTS)[number];

/** What is kept in each. */
export interface Saved {
  readonly when: number;
  readonly build: string;
  readonly data: SaveData;
  /** How far it has got, in a few words. Older ones do not say. */
  readonly about?: readonly Told[];
}
export interface Kept extends Saved {
  readonly slot: Slot;
}

/** 1, 2 or 3, as the player knows them. */
export const numberOf = (slot: Slot): number => SLOTS.indexOf(slot) + 1;

/** The one that was played last. */
export const latest = (games: readonly Kept[]): Kept | undefined =>
  games.reduce<Kept | undefined>((a, b) => (a && a.when >= b.when ? a : b), undefined);

/** Where a new one can go without anybody losing theirs. */
export const free = (games: readonly Kept[]): Slot | undefined =>
  SLOTS.find((s) => !games.some((g) => g.slot === s));
