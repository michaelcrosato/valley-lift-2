import { defineState, type Entity, type World } from '#kernel/index.ts';
import { WORLD_SIZE } from '#world/layout.ts';

/** The paper is squared: so many squares along a side, and so many metres each. */
export const SQUARES = 128;
export const SQUARE = WORLD_SIZE / SQUARES;
const HALF = WORLD_SIZE / 2;
/** How many squares one number holds, and how many numbers a row takes. */
const BITS = 32;
const ROW = SQUARES / BITS;

/** Something that happened to you there and that you have written down. */
export interface Note {
  readonly what: 'crash' | 'fog' | 'wire';
  readonly x: number;
  readonly z: number;
  readonly day: number;
}

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** What the pilot has drawn of the valley, and where on it they take themselves to be. */
export interface ChartData {
  /** A bit for every square, row by row from the north-west: it has been seen. */
  seen: number[];
  /** How many of those that a helicopter can get to that makes. */
  count: number;
  /** Where you last knew for certain that you were, which way you flew then, and the hour, counted like `hoursAt`. */
  sure: (Spot & { readonly heading: number; readonly at: number }) | null;
  /**
   * For as long as you see too little to tell where you are: where you must be by your compass, your speed and your watch.
   * It knows nothing of the wind.
   */
  reckoned: Spot | null;
  /** The time at which that began. */
  since: number;
  notes: Note[];
  /** The map has been unfolded at least once. */
  looked: boolean;
  /** Which of the four quarters of the squares was looked at last. */
  turn: number;
}
export const Chart = defineState<ChartData>('chart', () => ({
  seen: Array.from({ length: SQUARES * ROW }, () => 0),
  count: 0,
  sure: null,
  reckoned: null,
  since: 0,
  notes: [],
  looked: false,
  turn: 0,
}));

/** Which square a spot is in along one side. */
export const squareAt = (metres: number): number =>
  Math.min(SQUARES - 1, Math.max(0, Math.floor((metres + HALF) / SQUARE)));
/** The middle of a square along one side. */
export const middleOf = (square: number): number => (square + 0.5) * SQUARE - HALF;

export const isDrawn = ({ seen }: Pick<ChartData, 'seen'>, i: number, j: number): boolean =>
  ((seen[j * ROW + (i >> 5)]! >>> (i & 31)) & 1) === 1;
/** Draws a square. Whether it is new. */
export const draw = (c: ChartData, i: number, j: number): boolean => {
  if (isDrawn(c, i, j)) return false;
  // Kept as whole numbers above 0, which are shorter to write down.
  const k = j * ROW + (i >> 5);
  c.seen[k] = (c.seen[k]! | (1 << (i & 31))) >>> 0;
  return true;
};

/** Metres from the middle of the valley that one gets to before the wind turns one round. See `border`. */
const REACH = WORLD_SIZE / 2 - 700;
export const reachable = (i: number, j: number): boolean =>
  Math.max(Math.abs(middleOf(i)), Math.abs(middleOf(j))) < REACH;
const ALL =
  Array.from({ length: SQUARES }, (_, i) => Math.abs(middleOf(i)) < REACH).filter(Boolean).length ** 2;
/** How much of the valley is on the paper, 0 to 1. */
export const shareOf = (c: Pick<ChartData, 'count'>): number => c.count / ALL;

/** Condition: you see too little to tell where you are. */
export const lost = (world: World): boolean => world.state(Chart).reckoned !== null;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** So many hundredths of the valley are on the paper now. */
    'chart:grown': { percent: number };
    /** The map was unfolded for the first time. */
    'chart:looked': { percent: number };
    /** You do not know any more where you are, or you do again: after so many seconds, and so many metres from where you thought. */
    'chart:lost': { craft: Entity };
    'chart:found': { craft: Entity; after: number; off: number };
  }
  interface GameCommands {
    /** Unfolds the map. */
    'chart:look': Record<string, never>;
  }
}
