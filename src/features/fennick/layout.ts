import { boxes, type Thing } from '#features/places/api.ts';
import layout from './layout.json' with { type: 'json' };

const LOOSE = new Set(['aid-truck', 'aid-tent', 'well', 'wall', 'cart']);

export const things: readonly Thing[] = layout.things;
export const { people, freight } = layout;
export const solids = boxes(things, (what) => (LOOSE.has(what) ? 'prop' : 'building'));
