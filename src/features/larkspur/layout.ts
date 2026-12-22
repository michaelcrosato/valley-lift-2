import { boxes, type Thing } from '#features/places/api.ts';
import layout from './layout.json' with { type: 'json' };

export const things: readonly Thing[] = layout.things;
export const { people, freight } = layout;
export const solids = boxes(things);
