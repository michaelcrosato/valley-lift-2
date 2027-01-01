import { defineState, type Entity, type World } from '#kernel/index.ts';
import { finished, hoursSince } from '#features/jobs/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';

/** Who sits in your door and looks down for you. */
export const HE = 'casper';
/** What he gets for a job that he was along for. He says it in words, which are in text.ts. */
export const WAGE = 30;

/** Which way something is, as seen by whoever flies. */
export type Way = 'left' | 'right' | 'front' | 'behind';
/** A word or two over the intercom: a line in text.ts, with a number of metres in it, or a direction, or both. */
export interface Call {
  readonly say: string;
  readonly n?: number;
  readonly way?: Way;
}

/** What he has in his head while he looks down. */
export interface Eyes {
  /** When he last opened his mouth, and with what. */
  at: number;
  last: 'height' | 'drift' | 'other';
  /** The last height he called, in metres. He does not call it again before it has been higher than that. */
  height: number;
  /** When he last said how far it is off to one side, and what he said. */
  since: number;
  drift: string;
  /** He has told you to hold it there. */
  holds: boolean;
  /** You have been far enough away from it for him to begin again. */
  comes: boolean;
  /** When he last warned you of what. */
  readonly warned: Record<string, number>;
}
export const newEyes = (): Eyes => ({
  at: 0,
  last: 'other',
  height: 0,
  since: 0,
  drift: '',
  holds: false,
  comes: false,
  warned: {},
});

export interface CrewData {
  hired: boolean;
  /** You have told him to stay on the ground. */
  stays: boolean;
  /** When you said yes, and when he last got in or out. World time. */
  since: number;
  moved: number;
  /** The day you last said no to him, or nothing. */
  asked: number | null;
  /** When he last saw that there was too much in there for him. */
  heavy: number | null;
  /** The job he has been along for. */
  job: number | null;
  readonly eyes: Eyes;
}
export const Crew = defineState<CrewData>(
  'crew',
  () => ({
    hired: false,
    stays: false,
    since: 0,
    moved: 0,
    asked: null,
    heavy: null,
    job: null,
    eyes: newEyes(),
  }),
  { version: 1 },
);

/** He sits in the door of this one, or behind it. */
export const alongIn = (world: World, craft: Entity | null | undefined): PersonData | undefined => {
  const p = findPerson(world, HE);
  return p?.aboard?.watch && p.aboard.craft === craft && p.aboard.inside >= 1 ? p : undefined;
};
/** The bicycle that he owes his sister comes first, and then he has to have seen enough of his mother's stall. */
export const restless = (world: World): boolean =>
  finished('bicycle')(world) && hoursSince(world, 'casper.home') > 30;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** You could do with him, and he is out with the long pole and has lamps to light first. */
    'crew:round': { craft: Entity };
    /** What he says over the intercom. It is no line for the radio: short, and gone at once. */
    'crew:call': Pick<Call, keyof Call>;
    /** You have left, and he was still on his way. */
    'crew:left': { craft: Entity };
    /** He would have got in, but there is too much in there already. */
    'crew:heavy': { craft: Entity };
    /** He has his money for a job. */
    'crew:paid': { job: number };
    /** You have told him to come along, or to stay where he is. */
    'crew:told': { along: boolean };
  }
  interface GameCommands {
    'crew:along': { along: boolean };
  }
}
