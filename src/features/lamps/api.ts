import { defineState, type World } from '#kernel/index.ts';
import { reached } from '#features/casper/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { TOWN } from '#features/oil/api.ts';
import { findPerson, livesAt } from '#features/people/api.ts';

/** A flame: since when it has burnt, in the time of the world, and the hour at which it goes out, like `hoursAt`. */
export interface Flame {
  readonly since: number;
  readonly until: number;
}

/**
 * What somebody is at who lights the lamps: he fills his can at the rack, fetches the long pole, goes from one to the next,
 * and leans the pole back where it was.
 */
export type Does = 'fills' | 'fetches' | 'lights' | 'returns';
export interface Round {
  does: Does;
  /** The lamp they are at, or on their way to. */
  lamp: number | null;
  /** Since when they have been at it, in the spot where it is done. Null on the way there. */
  since: number | null;
  /** How many they have lit. */
  count: number;
  /** Since when he has been standing at the very first one, until his mother is there too. */
  waits?: number;
}

export interface LampsData {
  /** What burns, by the number of the lamp: first those in the street, then the lanterns round the landing field. */
  lit: (Flame | null)[];
  /** The evening for which the can was filled last. Evenings are counted like days, and go on until noon. */
  evening: number;
  /** On how many evenings there has been light. */
  evenings: number;
  /** Who has lit the street that evening. */
  by?: string;
  /** Who is out with a flame right now. */
  rounds: Record<string, Round>;
  /** Who stands by the well and talks. */
  circle: string[];
  /** The last evening on which somebody has counted them. */
  counted: number;
}

/** So many in the streets of Sorrel, and so many round its landing field. */
export const STREET = 6;
export const FIELD = 4;

export const Lamps = defineState<LampsData>('lamps', () => ({
  lit: Array.from({ length: STREET + FIELD }, () => null),
  evening: -1,
  evenings: 0,
  rounds: {},
  circle: [],
  counted: -1,
}));

/** Who lights them, if they are at home: those in the street with a long pole, and those round the field with a box of matches. */
export const LIGHTER = 'casper';
export const HELPER = 'tilda';
/** And who has to be there on the first evening. She does it herself while he is away. */
export const MOTHER = 'hedda';

/** Who goes round with the pole tonight. He may sit in the door of a helicopter, or at somebody else's fire. */
export const lighter = (world: World): string | undefined => {
  if (!reached('home')(world)) return undefined;
  const here = livesAt(LIGHTER, TOWN)(world) && !findPerson(world, LIGHTER)?.aboard;
  return here ? LIGHTER : MOTHER;
};
/** Who is out with it right now. */
export const outWithPole = (world: World): string | undefined => {
  const { rounds } = world.state(Lamps);
  return [LIGHTER, MOTHER].find((who) => rounds[who]);
};
/** The lamps of this evening are hers. */
export const hers = (world: World): boolean => world.state(Lamps).by === MOTHER;

/** Which evening it is at an hour, counted like `hoursAt`. */
export const eveningOf = (hours: number): number => Math.floor((hours - 12) / 24);
/** Condition: the lamps of Sorrel are lit tonight, or will be in a moment. In the small hours they still count. */
export const lighted = (world: World): boolean => {
  const { evening, evenings } = world.state(Lamps);
  return evenings > 0 && evening === eveningOf(hoursAt(world));
};
/** Condition: he is out with his pole on the very first evening there is light. */
export const veryFirst = (world: World): boolean => {
  const { rounds, evenings } = world.state(Lamps);
  return rounds[LIGHTER] !== undefined && evenings === (lighted(world) ? 1 : 0);
};
/** How many of those in the street burn. */
export const burning = (world: World): number =>
  world
    .state(Lamps)
    .lit.slice(0, STREET)
    .filter((f) => f !== null).length;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Whoever lights them has filled the can, for so many evenings by now. */
    'lamps:filled': { who: string; evenings: number };
    /** One of them burns. It is so many-th on the round of whoever has lit it. */
    'lamps:lit': { lamp: number; who: string; count: number; evenings: number };
    /** Whoever has lit their last one is done for tonight, and has put away what they lit it with. */
    'lamps:home': { who: string; evenings: number };
    /** Somebody has gone round and counted them. */
    'lamps:counted': { count: number; evenings: number };
    /** One has burnt out, and so many are left. */
    'lamps:out': { lamp: number; left: number };
  }
}
