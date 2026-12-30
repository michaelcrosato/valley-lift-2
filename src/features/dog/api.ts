import { defineState } from '#kernel/index.ts';
import type { Point } from '#features/people/api.ts';

/** How it holds itself once it is where it was going. */
export type Holds =
  'stands' | 'sits' | 'lies' | 'dozes' | 'curls' | 'sniffs' | 'barks' | 'shakes' | 'scratches';

/**
 * The dog at Camp Larkspur. It has lived under the broken tail beside the pad for longer than anybody knew. Whoever sits
 * still with the engine off sees it come nearer, and one day it stays.
 */
export interface DogData {
  /** Nobody has seen it yet; it does not trust anybody yet; it lives here. */
  stage: 'hidden' | 'shy' | 'home';
  /** How far it trusts you, 0 to 1. */
  trust: number;
  /** World time of its last step, and where it was the step before, so that the picture can blend between the two. */
  at: number;
  x: number;
  z: number;
  /** Compass radians. */
  heading: number;
  px: number;
  pz: number;
  was: number;
  /** m/s, and strides taken so far. */
  speed: number;
  way: number;
  /** What it is up to, and until when, if that is over by itself. */
  goal: string;
  until: number;
  /** Corners still ahead of it, how fast it takes them, and what it does at the end. */
  path: Point[];
  pace: number;
  holds: Holds;
  face: number | null;
  /** What it looks at: a spot, and how high above the ground that is. */
  look: (Point & { readonly up: number }) | null;
  /** 0 to 1. */
  wags: number;
  pants: number;
  /** World time of its last bark, how many are still to come, and when the next. */
  barked: number;
  barks: number;
  next: number;
  /** It has seen you come home since you last left. */
  greeted: boolean;
  /** Rain in its coat, 0 to 1. */
  wet: number;
  /** Farthest it has come, as a number among its steps. */
  came: number;
}
export const Dog = defineState<DogData>('dog', () => ({
  ...{ stage: 'hidden', trust: 0, at: 0, x: 0, z: 0, heading: 0, px: 0, pz: 0, was: 0, speed: 0, way: 0 },
  ...{ goal: '', until: 0, path: [], pace: 0, holds: 'stands', face: null, look: null, wags: 0, pants: 0 },
  ...{ barked: -100, barks: 0, next: 0, greeted: true, wet: 0, came: 0 },
}));
/** Seconds between two steps of it. */
export const STEP = 0.1;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** It has come out for the first time, or sits down nearer to you than before. */
    'dog:seen': Record<string, never>;
    'dog:nearer': { step: number };
    /** A rotor has frightened it away again. */
    'dog:fled': { step: number };
    /** It lives at the camp from now on. */
    'dog:stays': Record<string, never>;
    /** It sits at your door, because you are back. */
    'dog:greets': Record<string, never>;
    'dog:barks': { x: number; z: number };
    /** It shakes the rain out of its coat. */
    'dog:shakes': { x: number; z: number };
  }
}
