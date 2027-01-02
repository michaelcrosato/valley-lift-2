import { defineComponent, defineService, defineState, type Entity } from '#kernel/index.ts';
import type { Beast } from './herd.ts';

/** What makes a cow on a line uneasy: that it swings, that it turns, the wind, how deep it is, and that nothing happens. */
export type Worry = 'swings' | 'turns' | 'rushes' | 'high' | 'hangs';
/** One of the five on Arnica. */
export interface Cow {
  /** Message id of her name. */
  readonly name: string;
  readonly kg: number;
  /** Against a cow of middling size. */
  readonly size: number;
  /** Litres she has in the morning. */
  readonly milk: number;
  /** Her bell, hertz, and her voice, against that of the others. */
  readonly bell: number;
  readonly voice: number;
  /** How much each of these is to her. What is left out is as much as it is to most cows, or nothing for the last two. */
  readonly heeds: Partial<Record<Worry, number>>;
  /** She has a go at it as soon as her feet are off the ground. */
  readonly starts?: true;
}
/** In the order in which they come down. Runa sends the one who minds least, and has to look the longest for the last. */
export const COWS = {
  duchess: {
    ...{ name: 'cows.duchess', kg: 470, size: 1, milk: 17, bell: 1, voice: 1 },
    heeds: { swings: 0.5, turns: 0.5, rushes: 0.5 },
  },
  feather: {
    ...{ name: 'cows.feather', kg: 790, size: 1.09, milk: 22, bell: 0.72, voice: 0.8 },
    heeds: { swings: 0.8, turns: 0.8 },
  },
  tuesday: {
    ...{ name: 'cows.tuesday', kg: 430, size: 0.97, milk: 14, bell: 1.26, voice: 1.12 },
    heeds: { turns: 1.6, hangs: 1 },
  },
  skylark: {
    ...{ name: 'cows.skylark', kg: 410, size: 0.95, milk: 13, bell: 1.5, voice: 1.2 },
    heeds: { high: 1 },
  },
  pardon: {
    ...{ name: 'cows.pardon', kg: 500, size: 1.01, milk: 16, bell: 1.12, voice: 0.94 },
    heeds: { swings: 1.9, turns: 1.3, rushes: 1.3 },
    starts: true,
  },
} as const satisfies Readonly<Record<string, Cow>>;
export type Who = keyof typeof COWS;
export const ORDER = Object.keys(COWS) as Who[];
export const cowOf = (who: Who): Cow => COWS[who];

/** The job, whoever's turn it is. */
export const DOWN = 'cow-down';
/** What her load is called in LOADS and SHAPES. */
export const loadKind = (who: Who): string => `cow-${who}`;

/** Yara takes the sling off once the cow stands on the common: she comes, sees to it, and goes home with it. */
export type Does = 'comes' | 'unties' | 'stows';
export interface CowsData {
  /** Those who are down, in the order in which they came. */
  down: Who[];
  /** The one who stands in the sling, or hangs in it. */
  sling: { readonly who: Who; readonly load: Entity } | null;
  /** What Yara is at, since then. She has something to do from when a cow has arrived until the sling is put away. */
  hand: { does: Does; since: number } | null;
  /** The last one who came: when, counted like `hoursAt`, with how many litres, and whether she stood inside the fence. */
  last: { readonly who: Who; readonly hour: number; readonly milk: number; readonly inside: boolean } | null;
}
export const Cows = defineState<CowsData>('cows', () => ({ down: [], sling: null, hand: null, last: null }));

export type Mood = 'calm' | 'uneasy' | 'kicks';
/** How a cow takes it that she hangs under a helicopter. */
export interface TemperData {
  readonly who: Who;
  /** 0 chews, 1 has had enough. */
  nerve: number;
  /** Seconds for which she goes on kicking, and how many kicks of this fit are behind her. */
  kicks: number;
  kicked: number;
  mood: Mood;
  /** What troubles her most at the moment. */
  over: Worry | null;
  /** Litres left. */
  milk: number;
}
export const Temper = defineComponent<TemperData>('cows.temper');

/** The herd, up there and down here, without the one in the sling. It is not saved: nothing depends on where they graze. */
export interface HerdService {
  readonly all: Map<Who, Beast>;
  /** World time of their last step. */
  at: number;
}
export const Herd = defineService<HerdService>('cows.herd');
/** Seconds between two steps of the herd. */
export const STEP = 0.1;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The one on the line feels another way about it now. */
    'cows:mood': { who: Who; mood: Mood; over: Worry | null; load: Entity };
    /** She lashes out. */
    'cows:kick': { who: Who; load: Entity };
    /** She stands on the common, or beside its fence, with so many litres in her. */
    'cows:down': { who: Who; inside: boolean; milk: number };
    /** Her sling is off. */
    'cows:loose': { who: Who };
  }
}
