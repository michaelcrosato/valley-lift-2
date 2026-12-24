import { smoothstep, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { PLACES } from '#features/places/api.ts';
import { rainAt, wetAt } from '#features/showers/api.ts';
import { things } from './layout.ts';

const { x, z } = things.find((t) => t.what === 'fire')!;

/**
 * How well the camp fire burns, 0 to 1, and how much rain falls into it. A shower puts it out, and once the wood is dry
 * again somebody lights it.
 */
export const fire = (world: World): { burns: number; rain: number } => {
  const place = world.content(PLACES).get('larkspur');
  if (!place) return { burns: 1, rain: 0 };
  const at = fromSite(place, x, z);
  return { burns: 1 - smoothstep(0.16, 0.6, wetAt(world, at.x, at.z)), rain: rainAt(world, at.x, at.z) };
};
