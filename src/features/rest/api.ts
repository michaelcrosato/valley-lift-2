import { clamp, defineRegistry, defineState, smoothstep, type World } from '#kernel/index.ts';
import { hourOf, rushing } from '#features/clock/api.ts';
import { idle, soon, workedBefore } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Person } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';

/** What is always worth lying down until: the best light of the day, and the first. */
export const UNTIL = { evening: 17.3, morning: 6.2 } as const;

/** Something worth lying down until. */
export interface Reason {
  /** The hour of the day at which they get up for it. */
  readonly hour: number;
  /** The words on the button: a text with {rest} in it. */
  readonly hint: string;
  readonly when?: (world: World) => boolean;
  /** No more than a nap: when somebody calls with work, Dagny wakes them. */
  readonly nap?: true;
}
export const REASONS = defineRegistry<Reason>('rest.until');

/** Nobody lies down for less than this many hours. */
const LEAST = 1;

/** Seconds in which the eyes close, and in which they open again. */
export const CLOSES = 0.45;
export const OPENS = 0.7;

export interface RestData {
  /** Up and about. Closing their eyes. Out, while hours go by. Coming round. Opening them. */
  stage: 'up' | 'nods' | 'sleeps' | 'stirs' | 'wakes';
  /** World time when that began. */
  since: number;
  /** Which of the REASONS it is. */
  until: string;
  /** What the mending cost that was done meanwhile. */
  mended: number;
  /** Somebody had work, so they were woken. */
  called: boolean;
}
export const Rest = defineState<RestData>(
  'rest',
  () => ({ stage: 'up', since: 0, until: 'evening', mended: 0, called: false }),
  { version: 2, migrate: (old) => ({ ...(old as RestData), called: false }) },
);

export const resting = (world: World): boolean => world.state(Rest).stage !== 'up';

/** What they would lie down until now, which is whatever comes first, and how many hours that is. */
export const nextRest = (
  world: World,
): { readonly until: string; readonly hint: string; readonly hour: number; readonly hours: number } =>
  [...world.content(REASONS)]
    .filter(([, r]) => r.when?.(world) ?? true)
    .map(([until, { hour, hint }]) => ({ until, hint, hour, hours: (hour - hourOf(world) + 24) % 24 }))
    .filter((r) => r.hours >= LEAST)
    .reduce((a, b) => (b.hours < a.hours ? b : a));

/** At home with the engine off, nobody aboard, nothing left to do, and nobody about to ask for something. */
export const mayRest = (world: World): boolean => {
  const at = playerAt(world);
  if (at?.place !== HOME || resting(world) || rushing(world)) return false;
  const { engine, wrecked, read } = at.craft;
  const quiet = !wrecked && read.landed && (engine === 'off' || engine === 'stopping');
  return (
    quiet &&
    idle(world) &&
    !soon(world) &&
    workedBefore(world) &&
    world.state(Radio).question === null &&
    ![...world.query(Person)].some(([, p]) => p.aboard?.craft === at.entity)
  );
};

/** Seconds it takes to watch so many hours go by. */
export const watched = (hours: number): number => clamp(1.7 + hours * 0.46, 3, 7);

/** How much of the picture is gone, 0 to 1. Eyes close and open again, and in between it is somewhere else. */
export const shut = (world: World): number => {
  const { stage, since } = world.state(Rest);
  const gone = world.time - since;
  if (stage === 'nods' || stage === 'stirs') return smoothstep(0, CLOSES, gone);
  if (stage === 'sleeps' || stage === 'wakes') return 1 - smoothstep(0, OPENS, gone);
  return 0;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** They are up again. `mended` is what it cost to mend the helicopter meanwhile. `called` if somebody has work. */
    'rest:over': { until: string; hour: number; mended: number; called: boolean };
  }
  interface GameCommands {
    /** Lies down for as long as `nextRest` says. */
    'rest:begin': Record<string, never>;
    /** Gets up, whatever the hour. */
    'rest:stop': Record<string, never>;
  }
}
