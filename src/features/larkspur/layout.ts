import { awnings, boxes, type Thing } from '#features/places/api.ts';
import layout from './layout.json' with { type: 'json' };

export const things: readonly Thing[] = layout.things;
export const { spots, beds, freight } = layout;
export const roofs = awnings(layout.roofs);
export const solids = boxes(things);
