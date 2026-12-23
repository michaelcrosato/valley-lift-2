import { defineRegistry, defineState, type World } from '#kernel/index.ts';

export type Params = Readonly<Record<string, string | number>>;

/** What to do next, for the screen: a message, and a spot to head for. */
export interface Objective {
  readonly text: string;
  readonly params?: Params;
  readonly target?: { readonly x: number; readonly z: number; readonly place?: string };
  /** 0 to 1 while something is being done, such as loading. */
  readonly progress?: number;
}

/** One line on the pay slip. */
export interface SlipLine {
  readonly text: string;
  readonly params?: Params;
  readonly amount: number;
}

/** A piece of work. `data` belongs to its type and is plain JSON. */
export interface Job {
  readonly id: number;
  readonly type: string;
  /** Faction that asks and pays. */
  readonly client: string;
  /** Message ids and values for the card. */
  readonly title: string;
  readonly brief: string;
  readonly params: Params;
  readonly to: string;
  readonly pay: number;
  readonly bonus: number;
  /** Facts for the card: message id and values. */
  readonly facts: readonly { readonly label: string; readonly value: string; readonly params: Params }[];
  stage: string;
  /** When this stage began. */
  since: number;
  readonly data: Record<string, unknown>;
}
/** What a kind of job knows about a new one. The rest is filled in for it. */
export type NewJob = Omit<Job, 'id' | 'type' | 'since'>;

/** How a kind of job works. Add one with JOB_TYPES.entry in any feature. */
export interface JobType {
  /** A new job of this kind that would make sense now, or nothing. */
  make(world: World): NewJob | undefined;
  /** It was accepted. Put things in place. */
  begin(world: World, job: Job): void;
  /** Called ten times a second. Change `job.stage` as it goes on. */
  step(world: World, job: Job): 'done' | 'failed' | undefined;
  objective(world: World, job: Job): Objective | undefined;
  /** What gets paid, line by line, when it is done. */
  slip(world: World, job: Job): SlipLine[];
  /** Clears up when it is over, however it ended. */
  end?(world: World, job: Job): void;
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
  offer: Job | null;
  active: Job | null;
  /** The last job's pay slip, until the player has read it. */
  slip: Slip | null;
  /** Finished jobs, newest last. */
  done: { id: number; type: string; client: string; to: string; total: number; time: number }[];
  /** A job that went wrong and still needs doing. */
  again: Job | null;
  /** When Dagny may offer the next one. */
  quietUntil: number;
}
export const Jobs = defineState<JobsData>('jobs', () => ({
  next: 1,
  offer: null,
  active: null,
  slip: null,
  done: [],
  again: null,
  quietUntil: 15,
}));

/** Conditions for things that are said about work. */
export const firstJob = (world: World): boolean => world.state(Jobs).done.length === 0;
export const workedBefore = (world: World): boolean => !firstJob(world);
export const working =
  (stage?: string) =>
  (world: World): boolean => {
    const { active } = world.state(Jobs);
    return active !== null && (stage === undefined || active.stage === stage);
  };
/** The job has been at this stage for so many seconds. */
export const waited =
  (stage: string, seconds: number) =>
  (world: World): boolean => {
    const { active } = world.state(Jobs);
    return active?.stage === stage && world.time - active.since >= seconds;
  };
export const idle = (world: World): boolean => world.state(Jobs).active === null;
/** For things said once in every job. */
export const perJob = (world: World): number => world.state(Jobs).active?.id ?? 0;

export const objective = (world: World): Objective | undefined => {
  const { active } = world.state(Jobs);
  return active ? world.define(JOB_TYPES, active.type).objective(world, active) : undefined;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'jobs:offered': { job: Job };
    'jobs:accepted': { job: Job };
    'jobs:stage': { job: Job; stage: string; before: string };
    'jobs:paid': { slip: Slip };
    'jobs:failed': { job: Job; why: 'crash' | 'dropped' };
  }
  interface GameCommands {
    'jobs:accept': Record<string, never>;
    /** Give up on it. */
    'jobs:drop': Record<string, never>;
    /** The player has read the pay slip. */
    'jobs:read': Record<string, never>;
  }
}
