import { defineState, type World } from '#kernel/index.ts';
import type { Lodging } from '#features/people/api.ts';

/**
 * How far Casper and his mother have come since he got out in Sorrel: they walk up to each other, she says what she thinks
 * with a spoon, she holds him, they go in, and they are home.
 */
export type Stage = 'apart' | 'near' | 'spoon' | 'hug' | 'in' | 'home';

/** Where they meet, and which way she is from him, compass radians. */
export interface Meeting {
  readonly x: number;
  readonly z: number;
  readonly toHer: number;
  /** Where somebody would stand to see it, if there is a good place for that. */
  readonly from: { readonly x: number; readonly z: number } | null;
}

export interface CasperData {
  stage: Stage;
  /** The world's time when that began, and the hour, counted like the clock does. */
  since: number;
  hours: number;
  meet: Meeting | null;
  /** Blows of the spoon so far. */
  blows: number;
  /** Somebody has set out with him before. */
  tried: boolean;
}
export const Casper = defineState<CasperData>('casper', () => ({
  stage: 'apart',
  since: 0,
  hours: 0,
  meet: null,
  blows: 0,
  tried: false,
}));

/** Where he stands from then on: beside his mother's stall. */
export const LIVES: Lodging = { place: 'sorrel', home: 'stall-side', meet: 'stall-end' };

/** Condition: he has come this far, or further. */
export const reached =
  (stage: Stage, seconds = 0) =>
  (world: World): boolean => {
    const s = world.state(Casper);
    const far = STAGES.indexOf(s.stage) - STAGES.indexOf(stage);
    return far > 0 || (far === 0 && world.time - s.since >= seconds);
  };
const STAGES: readonly Stage[] = ['apart', 'near', 'spoon', 'hug', 'in', 'home'];

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** A wooden spoon on the sleeve of a thick coat. */
    'casper:spoon': { x: number; z: number };
  }
}
