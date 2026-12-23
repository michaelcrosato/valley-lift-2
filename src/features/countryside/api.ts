import { defineService, defineState, type Entity } from '#kernel/index.ts';
import type { Farm, FarmKind } from '#world/farm.ts';

export interface CountrysideService {
  /** Walls, fences, barns and hay: everything people have put on the land. */
  readonly farm: Farm;
  /** How much is left of each of them, 1 for whole, in the order of the list. Only what is SOFT ever changes. */
  readonly left: Float32Array;
  /** Goes up whenever something in `left` changes. */
  changes: number;
}
export const Countryside = defineService<CountrysideService>('countryside');

/** Something that gives way instead of standing in the way. */
export interface Soft {
  /** Metres tall, and from its middle to its edge. */
  readonly tall: number;
  readonly wide: number;
  /** What a helicopter has to push aside, kg. */
  readonly mass: number;
  /** The wind it stands, in m/s, and how quickly it goes in a stronger one. */
  readonly stands: number;
  readonly gives: number;
  /** With less than this left it all comes down. */
  readonly falls: number;
}
export const SOFT: Partial<Record<FarmKind, Soft>> = {
  haycock: { tall: 2.1, wide: 0.75, mass: 70, stands: 4, gives: 0.02, falls: 0.04 },
  stook: { tall: 1.65, wide: 0.6, mass: 45, stands: 4.5, gives: 0.03, falls: 0.5 },
  scarecrow: { tall: 1.95, wide: 0.35, mass: 12, stands: 6, gives: 0.07, falls: 0.5 },
};

/**
 * What a rotor or a pair of skids has been at: how much is left, by where it stands. Whatever is not here is whole.
 * `ruined` counts what you have brought down altogether.
 */
export const Loose = defineState<{ readonly left: Record<string, number>; ruined: number }>(
  'countryside.loose',
  () => ({ left: {}, ruined: 0 }),
);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Hay comes loose: `lost` is how much of a whole one just went. `hit` means that a helicopter ran into it. */
    'countryside:loose': {
      craft: Entity;
      what: FarmKind;
      x: number;
      y: number;
      z: number;
      lost: number;
      hit: boolean;
    };
    /** One is down, and somebody’s work with it. `count` is how many that makes. */
    'countryside:ruined': { craft: Entity; what: FarmKind; x: number; z: number; count: number };
  }
}
