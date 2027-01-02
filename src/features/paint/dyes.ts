import type { Vessel } from '#features/cargo/api.ts';
import { DYES } from '#features/teasel/api.ts';

/** What Luka makes paint of: his vats, and linseed oil. */
export const PAINTS = ['woad', 'madder', 'weld', 'green'] as const;
export type Paint = (typeof PAINTS)[number];

export const colourOf = (paint: Paint): string => DYES[paint];

/** The tub it comes in is a kind of crate for each colour, and looks the same for all of them. */
export const TUB = 'tub';
export const kindOf = (paint: Paint): string => `paint-${paint}`;
export const paintIn = (kind: string): Paint | undefined => PAINTS.find((p) => kindOf(p) === kind);

/** Litres. */
export const HOLDS = 30;
/**
 * A tub without a lid, metres. Twice as wide as the pot for the soup, so what is in it swings slower and goes higher up the
 * side. The same numbers are in assets/places/freight.py.
 */
export const vessel = (paint: Paint): Vessel => ({
  ...{ half: 0.2135, deep: 0.24, rim: 0.045 },
  ...{ holds: HOLDS, of: 'cargo.litres' },
  bare: { colour: colourOf(paint), bottom: 0.08 },
});
