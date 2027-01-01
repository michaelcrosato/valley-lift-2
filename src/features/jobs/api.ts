import { defineRegistry, defineState, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { FACTIONS } from '#features/factions/api.ts';
import { PLACES } from '#features/places/api.ts';

export type Params = Readonly<Record<string, string | number>>;

/** Something to read: a message id and its values. */
export interface Line {
  readonly text: string;
  readonly params?: Params;
}

/** What to do next, for the screen, and a spot to head for. */
export interface Objective extends Line {
  /**
   * With `land` the helicopter is wanted on the ground there, with `set` what hangs under it, and with `hover` right above
   * it, the skids between so many metres and so many above the ground. `y` is how high the spot is, and `heading` which way
   * it has to stand, where there is only one way. With `perch` only the skid on that side comes to rest, at the height `y`,
   * -1 for the left one and 1 for the right. With `about` nobody knows it any better than that: it is somewhere within so
   * many metres of there, and whoever is that near has to look for it.
   */
  readonly target?: {
    readonly x: number;
    readonly z: number;
    readonly y?: number;
    readonly heading?: number;
    readonly land?: true;
    readonly set?: true;
    readonly hover?: readonly [low: number, high: number];
    readonly perch?: -1 | 1;
    readonly about?: number;
  };
  /** 0 to 1 while something is being done, such as loading. */
  readonly progress?: number;
}

/** One line on the pay slip. */
export interface SlipLine extends Line {
  readonly amount: number;
}

/** Something worth knowing before you say yes: what it is about, and a line or more. */
export interface Fact {
  readonly label: string;
  readonly lines: readonly Line[];
}

/** A piece of work. `data` belongs to its type and is plain JSON. */
export interface Job {
  readonly id: number;
  readonly type: string;
  /** Which one of its type it is, for types that pick from a list. */
  readonly about: string;
  /** Whoever pays, and remembers how it went: a faction or a place. */
  readonly client: string;
  /** Message id of the name on the paper. Often the client's, but it can be somebody who asks for them. */
  readonly asks: string;
  /** Message ids and values for the paper. */
  readonly title: string;
  readonly brief: string;
  readonly params: Params;
  readonly to: string;
  readonly pay: number;
  readonly bonus: number;
  /** What else is paid, in words, where the paper would otherwise promise the bonus. */
  readonly terms?: Line;
  readonly facts: readonly Fact[];
  stage: string;
  /** When this stage began. */
  since: number;
  readonly data: Record<string, unknown>;
}
/** What a kind of job knows about a new one. The rest is filled in for it. */
export type NewJob = Omit<Job, 'id' | 'type' | 'since'>;

/**
 * The stage of a job of which everything has been handed over, and only the thanks are left. Nothing can go wrong with it
 * any more, whatever happens to the helicopter.
 */
export const GIVEN = 'given';

/** Something that cannot wait for long: what it is about, and for how many hours it still can. 0 is now. */
export interface Pressing {
  readonly about: string;
  readonly hours: number;
}

/** How a kind of job works. Add one with JOB_TYPES.entry in any feature. */
export interface JobType {
  /** A new job of this kind that would make sense now, or nothing. */
  make(world: World): NewJob | undefined;
  /**
   * What has come up of this kind that cannot wait. What was on offer is put aside for it if that can wait longer, and comes
   * up again afterwards.
   */
  presses?(world: World): readonly Pressing[];
  /** Nobody has said yes yet. Whether it still makes sense, or is taken back, because the hour for it has passed. */
  stands?(world: World, job: Job): boolean;
  /** It will be offered next time you are at home. Put things where you will find them, while nobody is looking. */
  prepare?(world: World, job: Job): void;
  /** Somebody has told you about it. */
  offered?(world: World, job: Job): void;
  /** You said yes. */
  begin?(world: World, job: Job): void;
  /** Called ten times a second. Change `job.stage` as it goes on. It has failed when what it is about is lost. */
  step(world: World, job: Job): 'done' | 'failed' | undefined;
  objective(world: World, job: Job): Objective | undefined;
  /** What gets paid, line by line, when it is done. */
  slip(world: World, job: Job): SlipLine[];
  /** Clears up when it is over, however it ended. */
  end?(world: World, job: Job): void;
  /** Whether everything it is about is still part of the game. A saved one of which that is not true is forgotten. */
  knows?(world: World, job: Job): boolean;
}
export const JOB_TYPES = defineRegistry<JobType>('jobs.types');

export interface Slip {
  readonly job: Job;
  readonly lines: readonly SlipLine[];
  readonly total: number;
  readonly standing: number;
}

export interface JobsData {
  next: number;
  /** Ready to go, and waiting for you to come home and hear about it. */
  coming: Job | null;
  offer: Job | null;
  active: Job | null;
  /** The last job's pay slip, until the player has read it. */
  slip: Slip | null;
  /** Finished jobs, newest last. */
  done: {
    readonly id: number;
    readonly type: string;
    readonly about: string;
    readonly client: string;
    readonly to: string;
    readonly total: number;
    readonly time: number;
    /** When that was, counted like `hoursAt`. Games from before 26 December do not know. */
    readonly hour?: number;
  }[];
  /** A job that went wrong and still needs doing. */
  again: Job | null;
  /** One that was on offer when something more urgent came up. Its crates still stand where they stood. */
  aside: Job | null;
  /** When Dagny may offer the next one. */
  quietUntil: number;
}
export const Jobs = defineState<JobsData>(
  'jobs',
  () => ({
    next: 1,
    coming: null,
    offer: null,
    active: null,
    slip: null,
    done: [],
    again: null,
    aside: null,
    quietUntil: 17,
  }),
  { version: 2, migrate: (old) => ({ ...(old as JobsData), aside: null }) },
);

/** Conditions for things that are said about work. */
export const firstJob = (world: World): boolean => world.state(Jobs).done.length === 0;
export const workedBefore = (world: World): boolean => !firstJob(world);
export const working =
  (stage?: string) =>
  (world: World): boolean => {
    const { active } = world.state(Jobs);
    return active !== null && (stage === undefined || active.stage === stage);
  };
/** The job in hand is this one of its list. */
export const workingOn =
  (about: string, stage?: string) =>
  (world: World): boolean =>
    working(stage)(world) && world.state(Jobs).active?.about === about;
export const finished =
  (about: string) =>
  (world: World): boolean =>
    world.state(Jobs).done.some((d) => d.about === about);
/** The job has been at this stage for so many seconds. */
export const waited =
  (stage: string, seconds: number) =>
  (world: World): boolean => {
    const { active } = world.state(Jobs);
    return active?.stage === stage && world.time - active.since >= seconds;
  };
export const idle = (world: World): boolean => world.state(Jobs).active === null;
/** Nobody has asked yet, but somebody would have something for you now. */
export const wanted = (world: World): boolean => {
  const { active, offer, coming, aside } = world.state(Jobs);
  if (active || offer) return false;
  return (
    coming !== null ||
    aside !== null ||
    [...world.content(JOB_TYPES).values()].some((t) => t.make(world) !== undefined)
  );
};
/** Somebody has something for you, and says so within a minute. */
export const soon = (world: World): boolean => {
  const { coming, quietUntil } = world.state(Jobs);
  return coming !== null && quietUntil - world.time < 60;
};
/** Nothing in hand, nothing on offer, nothing on its way, and the last slip has been read. */
export const nothingOn = (world: World): boolean => {
  const { active, offer, coming, slip } = world.state(Jobs);
  return !active && !offer && !coming && !slip;
};
/** How many hours of the clock ago this one of its list was done last. */
export const hoursSince = (world: World, about: string): number => {
  const hour = world.state(Jobs).done.findLast((d) => d.about === about)?.hour;
  return hour === undefined ? Infinity : hoursAt(world) - hour;
};
/** This one of its list is ready, and waits for you to come home. */
export const comingUp =
  (about: string) =>
  (world: World): boolean =>
    world.state(Jobs).coming?.about === about;
/** For things said once in every job. */
export const perJob = (world: World): number => world.state(Jobs).active?.id ?? 0;

/**
 * This is what you are doing from now on. Most jobs come from the paper on Dagny's table. Something you have agreed to
 * anywhere else can begin like this too, if there is nothing else in hand.
 */
export const takeOn = (world: World, job: Job): void => {
  world.state(Jobs).active = job;
  job.since = world.time;
  world.define(JOB_TYPES, job.type).begin?.(world, job);
  world.emit('jobs:accepted', { job });
};
/** What is known about a new job of that type, and the rest of it. */
export const jobOf = (world: World, type: string, made: NewJob): Job => ({
  ...made,
  id: world.state(Jobs).next++,
  type,
  since: world.time,
});

/** Nobody comes to you with anything new for so many seconds. */
export const quiet = (world: World, seconds: number): void => {
  world.state(Jobs).quietUntil = world.time + seconds;
};

/** Message id of what a client is called. */
export const clientName = (world: World, client: string): string =>
  (world.content(FACTIONS).get(client) ?? world.define(PLACES, client)).name;

export const objective = (world: World): Objective | undefined => {
  const { active } = world.state(Jobs);
  return active ? world.define(JOB_TYPES, active.type).objective(world, active) : undefined;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'jobs:offered': { job: Job };
    /** It was on offer, or about to be, and no longer makes sense. */
    'jobs:withdrawn': { job: Job; offered: boolean };
    'jobs:accepted': { job: Job };
    'jobs:stage': { job: Job; stage: string; before: string };
    'jobs:paid': { slip: Slip };
    'jobs:failed': { job: Job; why: 'crash' | 'dropped' | 'lost' };
  }
  interface GameCommands {
    'jobs:accept': Record<string, never>;
    /** Give up on it. */
    'jobs:drop': Record<string, never>;
    /** The player has read the pay slip. */
    'jobs:read': Record<string, never>;
  }
}
