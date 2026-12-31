import { defineState, type Quat, type Vec3 } from '#kernel/index.ts';

/** The job: a bicycle for his sister, handed over with one skid on the wall of her bridge. */
export const BICYCLE = 'bicycle';

/** Somewhere it stands on its stand, or goes to. `y` is the height of the ground under it, above the sea. */
export interface Stood {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
}
/**
 * What it is at. It stands beside his mother's stall, he wheels it to the helicopter, lifts it onto the step and straps it
 * there. On the bridge she lifts it over the wall, and from then on it stands there.
 */
export type At = 'stands' | 'rolls' | 'up' | 'aboard' | 'over' | 'down';
/** What Casper is at. */
export type His = 'waits' | 'takes' | 'brings' | 'lines' | 'lifts' | 'straps' | 'returns';
/** And Ylva, from the moment on when she sees you come. */
export type Hers = 'waits' | 'comes' | 'stands' | 'lifts' | 'rings' | 'returns' | 'done';

export interface BicycleData {
  at: At;
  /** When that began. */
  since: number;
  /** Where it stands, or will stand in a moment. Until Casper has built it there is none. */
  stood: Stood | null;
  /** Where it was when somebody began to lift it. */
  from: { readonly p: Vec3; readonly q: Quat } | null;
  his: { does: His; since: number };
  hers: { does: Hers; since: number };
  /** How much of the straps she has undone, 0 to 1. The first is off at a half. */
  undone: number;
  /** Which skid is on her wall, since when, and what everybody believes: a skid that only touches it does not count. */
  rest: { side: -1 | 0 | 1; since: number; told: -1 | 0 | 1 };
  /** How often a skid has come to rest on her wall in this job. */
  goes: number;
  /** It was aboard when the helicopter came down. */
  broken: boolean;
  /** How many of them that makes. */
  lost: number;
}
export const Bicycle = defineState<BicycleData>(
  'bicycle',
  () => ({
    at: 'stands',
    since: 0,
    stood: null,
    from: null,
    his: { does: 'waits', since: 0 },
    hers: { does: 'waits', since: 0 },
    undone: 0,
    rest: { side: 0, since: 0, told: 0 },
    goes: 0,
    broken: false,
    lost: 0,
  }),
  { version: 1 },
);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** It is strapped to the step of the helicopter, and he has let go of it. */
    'bicycle:up': { x: number; y: number; z: number };
    /** The left skid has come to rest on the wall beside her, for the so manieth time. */
    'bicycle:perched': { goes: number };
    /** It is up again before she was done. */
    'bicycle:off': { undone: number };
    /** The other skid is on the wall, and the bicycle hangs over the river. */
    'bicycle:wrong': { goes: number };
    /** She has one of the two straps off. */
    'bicycle:strap': { left: number };
    /** It stands on the road of the bridge. */
    'bicycle:given': { goes: number };
    'bicycle:bell': { x: number; y: number; z: number };
  }
}
