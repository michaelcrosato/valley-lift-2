import { defineState, type Entity, type World } from '#kernel/index.ts';
import { dropRing, Slung } from '#features/hook/api.ts';
import { findPerson, handOf, TIP, type PersonData, type Point } from '#features/people/api.ts';

/**
 * Beside a helicopter that has landed: they go to the ring, pick it up, bring it, hook it in, and get up again. With a pole
 * for one that hovers: they fetch it and plant it where they want the helicopter, lift the ring to it and hang it on, hold
 * it up, dodge when the helicopter gets too low, and get clear once the ring is in its hook.
 */
export type Does =
  | ('waits' | 'goes' | 'picks' | 'brings' | 'hooks' | 'up')
  | ('fetches' | 'plants' | 'lifts' | 'hangs' | 'holds' | 'dodges' | 'clears');
/** What they would have the pilot do, who sees nothing of what is right below. */
export type Wish = 'lower' | 'higher' | 'still' | 'ahead' | 'back' | 'left' | 'right';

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
  /** With this pole they reach up to one that hovers over `stand`. */
  readonly pole?: string;
  /** Seconds for which the ring has been at the hook above them. */
  on?: number;
  /** What the pilot should do, since when, and when that was last said. */
  wish?: { readonly what: Wish; readonly since: number };
  told?: number;
}
/** A pole with a fork at its end, for a ring and a hook that is out of reach. It stands in the ground until somebody has it. */
export interface Pole {
  x: number;
  z: number;
  has: string | null;
}
/** `poles` go by names that those who put them there have given them. Games from before 27 December have none. */
export const Rig = defineState<{ tasks: Task[]; poles?: Record<string, Pole> }>(
  'rig',
  () => ({ tasks: [] }),
  { version: 1 },
);

/** Which of the tools it is, and how high its tip is while it stands in the ground. */
export const TOOL = 'pole';
export const STUCK = 1.72;

/** With a pole they get a ring into a hook that is between so many metres and so many above the ground. */
export const HIGH = [2.1, 3.35] as const;
/** The skids of the Heron are so high then: that is what a pilot has to hold. */
export const HOVERS = [1.75, 3] as const;
/** So many metres from where the pole stood they follow a hook, and so many seconds they need with both of them still. */
export const STRETCH = 2;
export const TAKES = 0.8;

/** Puts a pole into the ground, or the one of that name somewhere else, unless somebody has it. */
export const setPole = (world: World, name: string, { x, z }: Point): void => {
  const poles = (world.state(Rig).poles ??= {});
  if (!poles[name]?.has) poles[name] = { x, z, has: null };
};
export const poleOf = (world: World, name: string | undefined): Pole | undefined =>
  name === undefined ? undefined : world.state(Rig).poles?.[name];
/** Takes one away for good. */
export const noPole = (world: World, name: string): void => {
  const { poles } = world.state(Rig);
  if (poles) Reflect.deleteProperty(poles, name);
};

/**
 * Tells somebody to hang a load into the hook of the next helicopter that lands within reach of its line. They have to be
 * yours already: engage them first. If it takes off while they are at it, they put the ring down and wait for the next. With
 * a `pole` they do it for one that hovers over their `stand` too, and are ready before it comes.
 */
export const rigOn = (
  world: World,
  {
    who,
    by,
    load,
    stand = null,
    pole,
  }: Pick<Task, 'who' | 'by' | 'load' | 'pole'> & { readonly stand?: Point | null },
): void => {
  if (rigging(world, load)?.who === who) return;
  rigOff(world, load);
  const since = world.time;
  world.state(Rig).tasks.push({
    ...{ who, by, load, stand, craft: null, does: 'waits', since, short: false },
    ...(pole !== undefined && stand && { pole }),
  });
};

/** Whoever is to hang this load up, until it is done. */
export const rigging = (world: World, load: Entity): Task | undefined =>
  world.state(Rig).tasks.find((t) => t.load === load);
/** How far they have got with a helicopter above them, 0 to 1. */
export const hanging = ({ does, on = 0 }: Task): number => (does === 'holds' ? on / TAKES : 0);

/** They put their pole into the ground before them. */
export const letPole = (p: PersonData, pole: Pole): void => {
  if (pole.has !== p.who) return;
  const { x, z } = handOf(p, 0, { x: TIP.x, y: 0, z: TIP.z });
  Object.assign(pole, { x, z, has: null });
  p.works = null;
  p.tool = null;
  p.hammer = null;
};

/** They need not any more, and put down a ring they have in their hand. They are still yours: let them go yourself. */
export const rigOff = (world: World, load: Entity): void => {
  const s = world.state(Rig);
  const t = rigging(world, load);
  if (!t) return;
  s.tasks = s.tasks.filter((q) => q !== t);
  const slung = world.get(load, Slung);
  if (slung?.held) dropRing(world, load, slung.ring);
  const p = findPerson(world, t.who);
  const pole = poleOf(world, t.pole);
  if (p && pole) letPole(p, pole);
  else if (pole?.has === t.who) pole.has = null;
  if (p?.busy === t.by) p.hand = null;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has a ring in their hand, and has hung it into the hook. */
    'rig:took': { who: string; load: Entity };
    'rig:on': { who: string; load: Entity; craft: Entity };
    /** It has landed near a load, and the line does not get as far as its hook. So many metres are missing. */
    'rig:short': { who: string; load: Entity; craft: Entity; by: number };
    /** They stand there with their pole, and it does not come right. By so many metres, or m/s. */
    'rig:wants': { who: string; load: Entity; craft: Entity; what: Wish; by: number };
  }
}
