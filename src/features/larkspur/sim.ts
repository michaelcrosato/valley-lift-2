import { defineSim } from '#kernel/index.ts';
import { PADS, SITES } from '#world/layout.ts';
import { PLACES } from '#features/places/api.ts';
import { freight, solids } from './layout.ts';

const { x, z, heading } = SITES.larkspur;

export default defineSim({
  id: 'larkspur',
  content: [
    PLACES.entry('larkspur', {
      name: 'places.larkspur',
      x,
      z,
      heading,
      radius: PADS.larkspur.radius + 5,
      fuel: true,
      freight,
      solids,
    }),
  ],
});
