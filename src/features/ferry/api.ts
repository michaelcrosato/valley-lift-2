import { defineState, type Entity, type World } from '#kernel/index.ts';
import type { Point } from '#features/people/api.ts';
import type { Calls } from '#features/rig/api.ts';
import { BANKS, type Bank } from './water.ts';

export { put } from './boat.ts';
export { FERRY, HULL } from './hull.ts';
export { BANKS, other, type Bank } from './water.ts';

/** What the job is about, on the list of jobs. */
export const BOAT = 'ferry-boat';
/** What the two halves of the rope are called among everything that hangs in the air, once it goes over. */
export const ropeId = (to: Bank): string => `ferry rope to ${to}`;
export const isRope = (id: string): boolean => BANKS.some((at) => id === ropeId(at));

/**
 * Oleg waits for you in Sorrel, rides, gets out beside her, walks up to her and climbs in. Out on the river he is aboard,
 * throws a rope to whoever stands on the bank, hauls her in on the other one, and holds her there.
 */
export type His = 'waits' | 'rides' | 'leaves' | 'goes' | 'climbs' | 'aboard' | 'throws' | 'hauls' | 'holds';
/** Luka stands by the river, pulls in the end of a rope that was thrown to him, takes it to the post and makes it fast. */
export type Theirs = 'away' | 'stands' | 'pulls' | 'ties';

/**
 * What somebody who goes over to see his brother is at: down to the river, pulls her over if she lies on the other side,
 * gets in, crosses, gets out, and meets him. The same way back, and both go home.
 */
export type Step = 'comes' | 'fetches' | 'boards' | 'crosses' | 'lands' | 'meets' | 'parts';
export interface Visit {
  /** Who goes over, and who waits for him there. */
  readonly who: string;
  readonly host: string;
  readonly from: Bank;
  /** He is on his way home. */
  back: boolean;
  does: Step;
  since: number;
  /** The very first one, after four years. */
  readonly first?: true;
}

export interface FerryData {
  hull: Entity | null;
  /** On the stones down the river, out on the water, or at a bank where she belongs. */
  at: 'stones' | 'river' | Bank;
  /** Since when the rope has been fast on either side. */
  ends: Record<Bank, number | null>;
  /** It hangs across, and she goes along it, since then. */
  up: number | null;
  /** The end of the rope is in the air, or somebody has it in his hands. */
  thrown: { readonly to: Bank; readonly since: number } | null;
  /** A stone on a line holds her there while nobody else does. */
  stone: Point | null;
  /** Somebody hauls her along the rope to that bank: to lie there, or to lie beside it first, as she came up the river. */
  pulled: { readonly to: Bank; readonly how: 'beside' | 'moored' } | null;
  /** Seconds she has been loose on the water, and has lain still enough within a throw of a bank. */
  loose: number;
  still: number;
  /** Seconds the ring has been at your hook, and what would bring your hook there. */
  on: number;
  calls: Calls;
  his: { does: His; since: number };
  theirs: { does: Theirs; since: number };
  /** You have put him down where he cannot get at her, by so many metres. */
  short: number;
  /** He has said that more comes in than he gets out, or that she is full. */
  wet: 0 | 1 | 2;
  /** Buckets he has had to bail out since you pulled her off the stones. */
  buckets: number;
  visit: Visit | null;
  /** The day of the last one, and who went over. How often anybody has. */
  last: { readonly day: number; readonly who: string } | null;
  crossings: number;
  /** The day on which somebody at Teasel could hear the valley for the first time. */
  heard: number | null;
  /** When somebody flew into the rope, counted like `hoursAt`. */
  torn: number | null;
}
export const Ferry = defineState<FerryData>(
  'ferry',
  () => ({
    ...{ hull: null, at: 'stones', ends: { teasel: null, sorrel: null }, up: null, thrown: null },
    ...{ stone: null, pulled: null, loose: 0, still: 0, on: 0, calls: {} },
    his: { does: 'waits', since: 0 },
    theirs: { does: 'away', since: 0 },
    ...{ short: 0, wet: 0, buckets: 0, visit: null, last: null, crossings: 0, heard: null, torn: null },
  }),
  { version: 1 },
);

/** Condition: one can go over without you. */
export const goes = (world: World): boolean => world.state(Ferry).up !== null;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** You have put him down too far from her, or on the wrong side of the river. */
    'ferry:short': { by: number };
    /** He is in her, for the first time since he cut her loose. */
    'ferry:climbed': { who: string };
    /** One bucket over the side. */
    'ferry:bailed': { aboard: number };
    /** She is off the stones. */
    'ferry:afloat': { hull: Entity };
    /** More comes in than he gets out, or she is as full as she gets. */
    'ferry:wet': { aboard: number; full: boolean };
    /** Nobody had hold of her, and the stone is down. */
    'ferry:stone': { hull: Entity };
    /** The rope is on its way to a bank, and it is fast there. */
    'ferry:thrown': { to: Bank };
    'ferry:tied': { at: Bank };
    /** She lies beside the bank, and the helicopter may let go. And it has. */
    'ferry:held': { at: Bank };
    'ferry:up': { hull: Entity };
    /** Somebody pulls her away from a bank, and has come to one. */
    'ferry:leaves': { from: Bank; who: string };
    'ferry:lands': { at: Bank; who: string };
    /** Two brothers on one bank, and the end of that. */
    'ferry:meets': { who: string; first: boolean };
    'ferry:parts': { who: string };
  }
}
