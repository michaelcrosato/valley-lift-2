import { clamp, hash2, smoothstep, type Vec3 } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { things } from './layout.ts';

/** How a kind of house is roofed. The same numbers as in assets/places/sorrel.py. */
interface Slates {
  /** How high the ridge is over the walls, for every metre the house is wide. */
  readonly rise: number;
  /** Metres by which the slates reach out over the walls, and beyond each gable. */
  readonly over: number;
  readonly ends: number;
  /** How far the ridge has sunk in the middle. */
  readonly sag: (seed: number) => number;
  /** Metres by which the upper floor is wider than the house, on every side. */
  readonly extra?: number;
}
const old = (seed: number): number => 0.06 + 0.05 * (seed % 3);
/** What has a whole roof with an eave along either side. The tower has a cap, and ruins let the rain in. */
const ROOFED: Readonly<Record<string, Slates>> = {
  shop: { rise: 0.4, over: 0.6, ends: 0.45, sag: () => 0.05 },
  hall: { rise: 0.52, over: 0.45, ends: 0.15, sag: () => 0.1 },
  'house-a': { rise: 0.42, over: 0.62, ends: 0.42, sag: old },
  'house-b': { rise: 0.42, over: 0.62, ends: 0.7, sag: old, extra: 0.22 },
  barn: { rise: 0.3, over: 0.5, ends: 0.5, sag: () => 0.12 },
};

/** A house of Sorrel, in the place's own axes, with its ridge along its own z. */
export interface Roofed {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Metres from the middle of the house to the edge of the slates, across and along the ridge. */
  readonly reach: number;
  readonly half: number;
  /** How high that edge is at its ends, and how much lower in the middle. */
  readonly high: number;
  readonly dip: number;
}
export const roofed: readonly Roofed[] = things.flatMap((t) => {
  const s = ROOFED[t.what];
  if (!s) return [];
  const [w, h, l] = t.size as [number, number, number];
  const wall = w / 2 + (s.extra ?? 0);
  const rise = w * s.rise;
  return {
    ...{ x: t.x, z: t.z, heading: (t.turn * Math.PI) / 180 },
    ...{ reach: wall + s.over, half: l / 2 + (s.extra ?? 0) + s.ends },
    ...{ high: h - rise - (s.over * rise) / wall + 0.05, dip: 0.45 * s.sag(t.seed ?? 1) },
  };
});

/** Where water leaves the slates, on the left (-1) or right (1) of the ridge and so far along it. */
export const dripsAt = (house: Roofed, side: number, along: number): Vec3 => {
  // The slates themselves end just inside of this.
  const { x, z } = fromSite(house, side * (house.reach + 0.03), along);
  return { x, y: house.high - house.dip * Math.cos((Math.PI / 2) * (along / house.half)), z };
};

/** Metres between two strings of water, one for each slate or so. */
const APART = 0.27;
/** What is in the way of the water, in the place's own axes: the porch of the shop, and the hatch of the bakery. */
const KEPT_OFF = [
  { spot: { x: -17.99, z: 13 }, wide: 1.75 },
  { spot: { x: 16.1, z: 22 }, wide: 1.6 },
] as const;

/** Every spot of a house from which water falls, as far from each other as the slates are wide. */
export const stringsOf = (house: Roofed): { readonly side: number; readonly along: number }[] =>
  [-1, 1].flatMap((side) =>
    Array.from({ length: Math.floor((2 * house.half) / APART) }, (_, i) => ({
      side,
      along: -house.half + (i + 0.5 + 0.5 * (hash2(i, side, 47) - 0.5)) * APART,
    })).filter(({ along }) =>
      KEPT_OFF.every(({ spot, wide }) => {
        const own = toSite(house, spot.x, spot.z);
        return Math.abs(own.x - side * house.reach) > 1.6 || Math.abs(own.z - along) > wide;
      }),
    ),
  );

/** The spot on the ground under an eave of a house that is nearest to somebody, all in the place's own axes. */
export const underEave = (house: Roofed, to: { x: number; z: number }): { x: number; z: number } => {
  const near = toSite(house, to.x, to.z);
  return fromSite(house, (near.x < 0 ? -1 : 1) * house.reach, clamp(near.z, -house.half, house.half));
};

/** How much runs off a roof, 0 to 1: at once when it rains, and for a good while after. */
export const runsOff = (rain: number, wet: number): number =>
  Math.max(rain ** 0.7, 0.55 * smoothstep(0.3, 1, wet));
