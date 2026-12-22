import { defineSim } from '#kernel/index.ts';
import { PADS, SITES } from '#world/layout.ts';
import { PLACES } from '#features/places/api.ts';
import { freight, solids } from './layout.ts';

const { x, z, heading } = SITES.fennick;

export default defineSim({
  id: 'fennick',
  content: [
    PLACES.entry('fennick', {
      name: 'places.fennick',
      faction: 'hands',
      x,
      z,
      heading,
      radius: PADS.fennick.radius + 5,
      freight,
      solids,
    }),
  ],
});
