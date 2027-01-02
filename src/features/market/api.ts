import { defineState, type Entity, type World } from '#kernel/index.ts';
import { hourOf } from '#features/clock/api.ts';
import { PLACES, standAt, type Spot } from '#features/places/api.ts';
import type { Post } from './spots.ts';

/** The first market day since the war, and every one after it. */
export const MARKET = 'market';
export const AGAIN = 'market-again';
/** Whoever has to do with it meanwhile is asked by this name. */
export const BY = 'market';
/** Who has sent you out for a year and never come along. */
export const SHE = 'dagny';
/** Who has something at Six Arch, where there is no cart. */
export const YLVA = 'ylva';
export const TOWN = 'sorrel';

/** What is for sale, by what its crate is called. Each has a table of its own. */
export const WARES = ['peaches', 'carved', 'cloth', 'cheese'] as const;
export type Ware = (typeof WARES)[number];
export interface Goods {
  /** Where it comes from, and the message id of that name. */
  readonly from: string;
  readonly name: string;
  /** Kilos of it. */
  readonly mass: number;
  /** Who sells it. If one of them is busy, the next one does. */
  readonly sellers: readonly string[];
  /** Where its table stands, in the axes of Sorrel: in a row across from the pad, where the wind of a rotor is nearly over. */
  readonly table: Spot;
}
export const GOODS: Readonly<Record<Ware, Goods>> = {
  peaches: {
    from: 'larkspur',
    name: 'places.larkspur',
    mass: 86,
    sellers: [SHE],
    table: { x: -4.4, z: 17.1, turn: 13 },
  },
  carved: {
    from: 'six-arch',
    name: 'narrows.bridge',
    mass: 12,
    sellers: ['casper', 'yara', 'tilda'],
    table: { x: 0.3, z: 18.5, turn: 2 },
  },
  cloth: {
    from: 'teasel',
    name: 'places.teasel',
    mass: 64,
    sellers: ['hedda', 'ottilie', 'tilda'],
    table: { x: 4.9, z: 18.4, turn: -9 },
  },
  cheese: {
    from: 'arnica',
    name: 'places.arnica',
    mass: 54,
    sellers: ['runa', 'ottilie', 'yara', 'tilda'],
    table: { x: 9.2, z: 16.9, turn: -21 },
  },
};
/** How far behind a table somebody stands who sells, and how far before it somebody who buys. Metres from its middle. */
const BEHIND = 0.78;
const BEFORE = 0.95;

/** The middle of a table, and where one stands at it: `side` 1 is behind it, -1 before it. */
export const tableAt = (world: World, ware: Ware): Post =>
  standAt(world.define(PLACES, TOWN), GOODS[ware].table);
export const atTable = (world: World, ware: Ware, side: 1 | -1, along = 0): Post => {
  const { x, z, heading } = tableAt(world, ware);
  const off = side > 0 ? BEHIND : -BEFORE;
  return {
    x: x + Math.cos(heading) * along - Math.sin(heading) * off,
    z: z + Math.sin(heading) * along + Math.cos(heading) * off,
    heading: side > 0 ? heading : heading + Math.PI,
  };
};

/** The bell rings at ten, or as soon as everything stands. */
export const BELL = 10;
/** Real seconds that people stand at the tables. Then there is nothing left on them. */
export const LASTS = 110;

/** How a ware gets from the pile to its table: somebody goes there, lifts it, carries it over, and sets it out. */
export type Does = 'goes' | 'lifts' | 'carries' | 'sets';
export interface Bringing {
  readonly who: string;
  does: Does;
  since: number;
}
/** What Ylva is at: nothing, on her way to you, waiting beside the mark, reaching up, and back again. */
export type Hands = 'post' | 'comes' | 'waits' | 'goes' | 'lifts' | 'returns';

export interface MarketData {
  /** The tables are out. */
  out: boolean;
  /** Since when something has been on its table. */
  stands: Partial<Record<Ware, number>>;
  sells: Partial<Record<Ware, string>>;
  brings: Partial<Record<Ware, Bringing>>;
  /** What has been waiting at the pile for how long, seconds: after a while somebody else takes it. */
  waits: Partial<Record<Ware, number>>;
  /** What the wind of your rotor has taken off its table. */
  blown: Ware[];
  /** Piles that lay on each table a moment ago. */
  left: Partial<Record<Ware, number>>;
  /** When the bell rang. */
  bell: number | null;
  over: boolean;
  hers: { does: Hands; since: number };
  /** Two spans of blue wool for the windscreen: bought, and tied to it. */
  wool: 'bought' | 'tied' | null;
  /** How often there has been one. */
  held: number;
}
export const Market = defineState<MarketData>('market', () => ({
  out: false,
  stands: {},
  sells: {},
  brings: {},
  waits: {},
  blown: [],
  left: {},
  bell: null,
  over: false,
  hers: { does: 'post', since: 0 },
  wool: null,
  held: 0,
}));

/** People are buying. */
export const open = (world: World): boolean => {
  const { bell, over } = world.state(Market);
  return bell !== null && !over;
};
/** Piles left on a table, out of 3. Nothing is sold before it stands there. */
export const pilesOn = (world: World, ware: Ware): number => {
  const s = world.state(Market);
  const since = s.stands[ware];
  if (since === undefined || s.blown.includes(ware)) return 0;
  if (s.over) return 0;
  const from = Math.max(since, s.bell ?? Infinity);
  // Not everybody pays in the same moment.
  const early = WARES.indexOf(ware) * 0.22;
  return world.time < from ? 3 : Math.max(0, 3 - Math.floor(((world.time - from) / LASTS) * 3.6 + early));
};
/** Minutes until the bell, as people say them. */
export const minutesLeft = (world: World): number =>
  Math.max(5, Math.round(((BELL - hourOf(world)) * 60) / 5) * 5);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Something is on its table, in the world: so many stand now. */
    'market:stands': { ware: Ware; x: number; y: number; z: number; count: number };
    /** The market is open, with so many tables. `early` is before ten. */
    'market:opens': { count: number; early: boolean };
    /** Somebody has paid for something. */
    'market:sold': { ware: Ware; x: number; y: number; z: number; left: number };
    'market:blown': { ware: Ware; x: number; y: number; z: number };
    'market:over': { count: number };
    /** Ylva has put her box in. */
    'market:given': { x: number; y: number; z: number };
    /** Dagny begins to tie the wool to the windscreen. */
    'market:ties': { x: number; y: number; z: number };
    /** The wool is on the windscreen. */
    'market:tied': { craft: Entity };
  }
}
