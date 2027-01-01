import { headingToQuat, vec3, type Quat, type Vec3 } from '#kernel/index.ts';
import type { Mark } from './yard.ts';

/**
 * What a place does to the land it stands on. Each one keeps its own in src/features/<place>/site.json. The terrain
 * generator reads all of them, so a new place is a new folder and a rebuilt map. No list to edit.
 *
 * Metres. x is east and z is south. `heading` is compass radians, clockwise from north. A place's own axes start in its
 * middle: x to the right, -z ahead.
 */
export interface Site {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Radius of the landing pad in the middle. */
  readonly pad?: number;
  /** Ground made flat. */
  readonly level?: {
    /** Height above the sea, chosen above the river so nothing floods. */
    readonly ground: number;
    /** Flat out to here, then eased into the hill by `blend`. */
    readonly radius: number;
    readonly blend: number;
  };
  /** Bare earth, paths, ruts and gravel within about 120 m, in its own axes. */
  readonly marks?: readonly Mark[];
  /** Strips in its own axes where no tree stands: middle, degrees clockwise, half the width and half the length. */
  readonly clear?: readonly {
    readonly x: number;
    readonly z: number;
    readonly turn: number;
    readonly wide: number;
    readonly long: number;
  }[];
  readonly roads?: readonly Road[];
  /** Where carts go down to the river, in its own axes: from up on the bank to the water's edge, and half the width. */
  readonly slips?: readonly { readonly points: readonly (readonly number[])[]; readonly wide: number }[];
  /** Walls, fences, hay and the like that stand around it. The fields further off fill up by themselves. */
  readonly farm?: readonly FarmWork[];
  /** The corners of land around it, in its own axes, from which the hay is in already. */
  readonly cleared?: readonly (readonly number[])[];
  /** Poles of the branch that brings the telegraph here, in its own axes, starting nearest the road. See line.ts. */
  readonly line?: readonly (readonly number[])[];
  /** Settlements in this valley are named after what grows around them. */
  readonly flower?: Flower;
}

/** A way across the land, as [x, z] in the world. Points on a bridge have a third number, the height of its deck. */
export interface Road {
  /** A road is made of gravel, with a ditch on either side. A track is two ruts in the grass. */
  readonly what: string;
  /**
   * Half the width of the ground made level for it, and how far the land on either side is eased to meet that. Along the
   * wall of a gorge it is a ledge cut into the rock, and both are less.
   */
  readonly width: number;
  readonly shoulder: number;
  readonly points: readonly (readonly number[])[];
}

/** Something people have put on the land around a place. See farm.ts. */
export interface FarmWork {
  /** One of FARM_KINDS. */
  readonly what: string;
  /** In the place's own axes. A wall or a fence runs from one to the next. Anything else stands on each of them. */
  readonly points: readonly (readonly number[])[];
  /** For anything else: one every so many metres along the line through the points instead. */
  readonly every?: number;
  /** Degrees clockwise from above, 0 faces -z. Left out, it stands any way round. */
  readonly turn?: number;
  readonly scale?: number;
  /** Walls and fences: how much of it is down or gone, 0 to 1. */
  readonly worn?: number;
}

/** Drifts of one wild flower. Colours are what the petals reflect, from the bottom of the stem to the top. */
export interface Flower {
  readonly low: readonly number[];
  readonly high: readonly number[];
  /** Metres: height of a stalk and size of a petal. */
  readonly tall: number;
  readonly petal: number;
  /** Nearest and furthest from the middle that it grows. */
  readonly from: number;
  readonly to: number;
}

type Spot = Pick<Site, 'x' | 'z' | 'heading'>;

/** A spot in a place's own axes, in the world. */
export const fromSite = (s: Spot, x: number, z: number): { x: number; z: number } => {
  const c = Math.cos(s.heading);
  const k = Math.sin(s.heading);
  return { x: s.x + x * c - z * k, z: s.z + x * k + z * c };
};

/** A spot in the world, in a place's own axes. */
export const toSite = (s: Spot, x: number, z: number): { x: number; z: number } => {
  const c = Math.cos(s.heading);
  const k = Math.sin(s.heading);
  const dx = x - s.x;
  const dz = z - s.z;
  return { x: dx * c + dz * k, z: dz * c - dx * k };
};

export const siteQuat = (s: Pick<Site, 'heading'>): Quat => headingToQuat(s.heading);
export const siteSpot = (s: Spot, y: number, x = 0, z = 0): Vec3 => {
  const q = fromSite(s, x, z);
  return vec3(q.x, y, q.z);
};
