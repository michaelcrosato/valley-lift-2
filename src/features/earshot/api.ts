import { clamp01, defineRegistry, defineState, type Vec3, type World } from '#kernel/index.ts';

/**
 * Somebody who makes a noise at their place when a helicopter is looking for it in the fog. The closer it comes, the
 * quicker they strike, so whoever flies can hear how far it is.
 */
export interface Caller {
  readonly place: string;
  readonly who: string;
  /** Where they stand for it: a spot of that place. */
  readonly spot: string;
  /** A pan is in their hands. A bell hangs somewhere above them, and they have hold of the rope. */
  readonly strikes: 'pan' | 'bell';
  /** Where the noise comes from, in the place's own axes, y above the ground of its pad. Otherwise from their hands. */
  readonly from?: Readonly<Vec3>;
  readonly when?: (world: World) => boolean;
}
/** What else one goes by the sound of, with a ring where it sounds: somebody who knocks on a tree. */
export type Struck = Caller['strikes'] | 'knock';
export const CALLERS = defineRegistry<Caller>('callers');

export interface Calling {
  /** World time of the next blow. Null while they are still on their way to where they strike. */
  next: number | null;
  /** For how many seconds the helicopter has been going away. */
  leaving: number;
  /** It has been right above the pad. */
  over: boolean;
}
export interface EarshotData {
  /** Who is at it, by the name of their entry among the CALLERS. */
  calls: Record<string, Calling>;
  /** Where the helicopter took off, until that is out of sight behind it. Nobody calls back who is only leaving. */
  from: string | null;
}
export const Earshot = defineState<EarshotData>('earshot', () => ({ calls: {}, from: null }));

/** Somebody at that place is at it, and has been heard. */
export const calledFrom = (world: World, place: string): boolean =>
  world.hasState(Earshot) &&
  Object.entries(world.state(Earshot).calls).some(
    ([id, c]) => c.next !== null && world.content(CALLERS).get(id)?.place === place,
  );

/** Seconds between two blows: right above the pad, and as far off as one can be heard. */
const GAPS = { pan: [0.3, 1.5], bell: [0.95, 2.7] } as const;
const NEAR = 20;
const FAR = 600;

/** Seconds between two blows for a helicopter so many metres from the pad. Half as far is always so much quicker. */
export const gapAt = (strikes: Caller['strikes'], metres: number): number => {
  const [near, far] = GAPS[strikes];
  const k = clamp01(Math.log(Math.max(metres, NEAR) / NEAR) / Math.log(FAR / NEAR));
  return near * (far / near) ** k;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The first blow, and then every single one with where it sounds. */
    'earshot:begin': { place: string; who: string; strikes: Caller['strikes'] };
    'earshot:blow': {
      place: string;
      who: string;
      strikes: Struck;
      x: number;
      y: number;
      z: number;
    };
    /** The helicopter stands right above the pad and cannot see it. */
    'earshot:over': { place: string; who: string; strikes: Caller['strikes'] };
    /** They have stopped: it is down, they can see it, or it has gone somewhere else. */
    'earshot:end': {
      place: string;
      who: string;
      strikes: Caller['strikes'];
      why: 'down' | 'seen' | 'gone';
    };
  }
}
