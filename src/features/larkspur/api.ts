import type { Spot } from '#features/places/api.ts';
import layout from './layout.json' with { type: 'json' };

const slab = layout.things.find((t) => t.what === 'footing')!;
/**
 * What a tower for the camp's radio operator was to stand on, in the camp's own axes, and how high it is, metres. That far
 * the builders had got. See `footing` in assets/places/larkspur.py.
 */
export const FOOTING: Pick<Spot, 'x' | 'z' | 'turn'> & { readonly high: number } = {
  ...{ x: slab.x, z: slab.z, turn: slab.turn },
  high: slab.size[1]!,
};
