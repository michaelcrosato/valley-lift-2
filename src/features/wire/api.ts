import { defineState, type Entity, type Vec3, type World } from '#kernel/index.ts';
import type { Bank } from '#features/narrows/api.ts';

/** A drum of telegraph wire in its frame, as assets/places/slung.py builds it. */
export const REEL = 'reel';
/** Metres from the axle of the drum to the outermost turn of the wire, and how high the axle is. */
export const WOUND = { radius: 0.43, axle: 0.68 } as const;
/** Where the drum stands in the camp and has plates on it, and two crates after it. In the axes of the camp. */
export const TABLE = { x: -9.2, z: -0.7, turn: -12 } as const;
/** The job: across the gap in Six Arch with it. */
export const WIRE = 'wire-gap';

/**
 * What Emil is at. He waits for you at the camp, rides along, and gets out on the far side. There he goes for the end of the
 * wire, takes it off the drum, brings it to the iron arm on the parapet and ties it there. He hooks the drum on, and stays.
 * Anywhere else he boards again after that.
 */
export type His =
  'waits' | 'rides' | 'leaves' | 'goes' | 'takes' | 'brings' | 'ties' | 'hooks' | 'boards' | 'stays';
/** And Ylva, once the drum is on her side and the wind is gone. */
export type Hers = 'waits' | 'goes' | 'takes' | 'brings' | 'ties' | 'returns' | 'done';

/**
 * What the top of Dagny's table is on: the drum, her own arms, the ground under the awning, or two crates, once there is no
 * drum any more.
 */
export type Top = 'drum' | 'arms' | 'awning' | 'crates';

/** The wire, from the moment on when somebody has its end in their hand. */
export interface Strung {
  /** That end: in Emil's hand, or on the iron arm on the far side. */
  first: Vec3;
  tied: boolean;
  /** The other one, when that is off the drum too: in Ylva's hand, or on her arm. Until then the rest is on the drum. */
  last: Vec3 | null;
  fast: boolean;
  /** How much of it there is between the two, metres. */
  out: number;
}

export interface WireData {
  /** The drum. Until somebody needs the wire it is a table. */
  drum: Entity | null;
  /** How many of them are gone. */
  lost: number;
  /** The day on which Sorrel's pump arrived. */
  pumped: number | null;
  strung: Strung | null;
  /** When somebody flew into it, once it hung across the gap. Hours, as the clock counts them. */
  torn: number | null;
  /** They have been told that there is a lot of it out. */
  long: boolean;
  /** How far the drum has turned in its frame while the wire ran off, radians. */
  turned: number;
  /** While she bends over it, `then` is what it will be on when she comes up again. */
  top: {
    on: Top;
    bends: { readonly since: number; readonly then: Top } | null;
    /** She has got another table. This one goes under the awning, and stays there. */
    spare?: true;
  };
  his: { does: His; since: number };
  hers: { does: Hers; since: number };
  /** You stand beside the drum, and the line is so many metres too short. */
  short: number;
  /** What you have said about the clip that the Front would like to put on it. `river` is where it went if you said nothing. */
  clip: 'on' | 'off' | 'river' | null;
}
export const Wire = defineState<WireData>(
  'wire',
  () => ({
    drum: null,
    lost: 0,
    pumped: null,
    strung: null,
    torn: null,
    long: false,
    turned: 0,
    top: { on: 'drum', bends: null },
    his: { does: 'waits', since: 0 },
    hers: { does: 'waits', since: 0 },
    short: 0,
    clip: null,
  }),
  { version: 1 },
);

/** Dagny needs the top of her table no more. She takes it off the crates, which stay where they are. */
export const spareTop = (world: World): void => {
  world.state(Wire).top.spare = true;
};
/** She has it in her arms by now, or it is under the awning, and the crates are bare. */
export const topOff = (world: World): boolean => {
  const { on, spare } = world.state(Wire).top;
  return spare === true && on !== 'crates';
};
/** And it is out of her way. */
export const topAway = (world: World): boolean => {
  const { on, bends, spare } = world.state(Wire).top;
  return spare === true && on === 'awning' && !bends;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has the end of the wire in their hand. */
    'wire:taken': { who: string; bank: Bank };
    /** It is made fast on that side. With `hers` it hangs across the gap. */
    'wire:tied': { who: string; bank: Bank };
    /** So many metres are off the drum, and that is a good deal more than it takes. */
    'wire:long': { out: number };
    /** Emil has had to let go of it, or it was torn out of his hand. */
    'wire:off': { out: number; tied: boolean };
    /** You have landed beside the drum, and the line does not get as far as the hook. So many metres are missing. */
    'wire:short': { by: number };
  }
}
