import { awnings, boxes, type Thing } from '#features/places/api.ts';
import layout from './layout.json' with { type: 'json' };

export const things: readonly Thing[] = layout.things;
export const { spots, beds, freight } = layout;
export const roofs = awnings(layout.roofs);
export const solids = boxes(things);
/** Metres of steel planks across the pad and along it, as `pad` in assets/places/larkspur.py lays them. */
export const matting = { wide: 15.8, long: 15.2 };
