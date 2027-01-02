import { defineState, type World } from '#kernel/index.ts';
import { workingOn } from '#features/jobs/api.ts';
import { beside, findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';

/** The first time somebody comes along to see whom she has been talking to. After that it is only butter. */
export const BUTTER = 'butter';
export const AGAIN = 'butter-again';
/** Whoever has to do with it meanwhile is asked by this name. */
export const BY = 'butter';
/** Oleg's old dough trough, with cream in it. */
export const TROUGH = 'trough';
/** The one who talks, the one who answers with a mirror, and the one who opens the lid. */
export const TALKS = 'tilda';
export const ANSWERS = 'nela';
export const OPENS = 'luka';
export const FROM = 'sorrel';
export const TO = 'teasel';

/** What is in there by now. */
export type Stuff = 'cream' | 'whipped' | 'lumps' | 'butter';
/** From so much shaking on it is stiff, and from so much on there are lumps in it. 1 is butter. */
export const [STIFF, LUMPS] = [0.45, 0.8];
export const stuffOf = (churned: number): Stuff =>
  churned >= 1 ? 'butter' : churned >= LUMPS ? 'lumps' : churned >= STIFF ? 'whipped' : 'cream';
/** What one sees when the lid is off: nobody calls it butter because of a few lumps. */
export type Dish = Exclude<Stuff, 'lumps'>;
export const dishOf = (churned: number): Dish => {
  const stuff = stuffOf(churned);
  return stuff === 'lumps' ? 'whipped' : stuff;
};
/** Kilos that forty litres of cream come to, and what they pay for each. */
export const [KILOS, EACH] = [16, 5];

/**
 * What two girls do who have known each other for weeks and have never met: walk up to each other, say something, shake
 * hands for too long, have a lid opened, look at what is in there, and say when they will see each other again.
 */
export const STEPS = ['comes', 'words', 'hands', 'opens', 'looks', 'parts', 'waves'] as const;
export type Step = (typeof STEPS)[number];
export interface Meeting {
  step: Step;
  since: number;
  /** Blows of a hammer that the lid has had. */
  blows: number;
  /** What he opens. */
  crate: number;
  /** Only he is there, and it is about the lid. */
  alone?: true;
}

/** Somebody who was up at four, in a warm seat. */
export interface Nap {
  /** How near she is to dropping off, 0 to 1. */
  drowsy: number;
  asleep: boolean;
  /** How near she is to waking up, 0 to 1. */
  stirs: number;
  /** Seconds since it has been quiet. */
  quiet: number;
}

export interface ButterData {
  /** How much of it is done, 0 to 1. */
  churned: number;
  /** Seconds in the air in which nothing has happened in there, and since the last of it went over the floor. */
  idle: number;
  dry: number;
  meet: Meeting | null;
  /** When they met. */
  met: number | null;
  nap: Nap | null;
  /** How often it was butter. */
  made: number;
}
export const Butter = defineState<ButterData>('butter', () => ({
  churned: 0,
  idle: 0,
  dry: 0,
  meet: null,
  met: null,
  nap: null,
  made: 0,
}));

/** They know each other. */
export const met = (world: World): boolean => world.state(Butter).met !== null;
/** You have the trough to see to, whoever comes along. */
export const churning =
  (stage?: string) =>
  (world: World): boolean =>
    workingOn(BUTTER, stage)(world) || workingOn(AGAIN, stage)(world);
/** She sits beside you, and it is about this. */
export const aboard = (world: World): boolean => workingOn(BUTTER)(world) && beside(TALKS)(world);
export const dozes = (world: World): boolean => world.state(Butter).nap?.asleep === true;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** One hears that it is something else now. */
    'butter:turned': { stuff: Stuff };
    /** A knock that the nails did not keep in. */
    'butter:spilt': { left: number };
    /** The next thing that two girls do. */
    'butter:meets': { step: Step };
    /** A blow on the lid, from below. */
    'butter:blow': { x: number; y: number; z: number };
    'butter:opened': { dish: Dish };
    'butter:asleep': { asleep: true };
    'butter:awake': { by: 'shaken' | 'bump' | 'quiet' };
  }
}
/** She has got out, and is so near to Sorrel that she walks home, metres. */
const NEAR = 300;
export const ashore = (world: World): boolean => {
  const p = findPerson(world, TALKS);
  const { x, z } = world.define(PLACES, FROM);
  return p?.aboard === null && Math.hypot(p.x - x, p.z - z) < NEAR;
};
