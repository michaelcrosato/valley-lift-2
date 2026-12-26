import { defineState, type Entity, type World } from '#kernel/index.ts';
import { dropRing, Slung } from '#features/hook/api.ts';
import { findPerson, type Point } from '#features/people/api.ts';

/** `up` is that they get to their feet again. */
export type Does = 'waits' | 'goes' | 'picks' | 'brings' | 'hooks' | 'up';
/** Somebody who sees to it that a load gets into the hook of a helicopter. */
export interface Task {
  readonly who: string;
  /** Who has engaged them for it. */
  readonly by: string;
  readonly load: Entity;
  /** Where they wait until a helicopter stands near enough. Without it, they stay where they are. */
  readonly stand: Point | null;
  /** The helicopter it goes to. */
  craft: Entity | null;
  does: Does;
  since: number;
  /** They have said already that the line does not get this far. */
  short: boolean;
}
export const Rig = defineState<{ tasks: Task[] }>('rig', () => ({ tasks: [] }), { version: 1 });

/**
 * Tells somebody to hang a load into the hook of the next helicopter that lands within reach of its line. They have to be
 * yours already: engage them first. If it takes off while they are at it, they put the ring down and wait for the next.
 */
export const rigOn = (
  world: World,
  { who, by, load, stand = null }: Pick<Task, 'who' | 'by' | 'load'> & { readonly stand?: Point | null },
): void => {
  if (rigging(world, load)?.who === who) return;
  rigOff(world, load);
  const since = world.time;
  world.state(Rig).tasks.push({ who, by, load, stand, craft: null, does: 'waits', since, short: false });
};

/** Whoever is to hang this load up, until it is done. */
export const rigging = (world: World, load: Entity): Task | undefined =>
  world.state(Rig).tasks.find((t) => t.load === load);

/** They need not any more, and put down a ring they have in their hand. They are still yours: let them go yourself. */
export const rigOff = (world: World, load: Entity): void => {
  const s = world.state(Rig);
  const t = rigging(world, load);
  if (!t) return;
  s.tasks = s.tasks.filter((q) => q !== t);
  const slung = world.get(load, Slung);
  if (slung?.held) dropRing(world, load, slung.ring);
  const p = findPerson(world, t.who);
  if (p?.busy === t.by) p.hand = null;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has a ring in their hand, and has hung it into the hook. */
    'rig:took': { who: string; load: Entity };
    'rig:on': { who: string; load: Entity; craft: Entity };
    /** It has landed near a load, and the line does not get as far as its hook. So many metres are missing. */
    'rig:short': { who: string; load: Entity; craft: Entity; by: number };
  }
}
