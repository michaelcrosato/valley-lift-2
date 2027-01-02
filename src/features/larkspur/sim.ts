import { defineSim } from '#kernel/index.ts';
import { LAID } from '#features/ground/api.ts';
import { onSite, PLACES } from '#features/places/api.ts';
import { beds, freight, matting, roofs, solids, spots } from './layout.ts';
import site from './site.json' with { type: 'json' };

export default defineSim({
  id: 'larkspur',
  content: [
    PLACES.entry('larkspur', {
      name: 'places.larkspur',
      ...onSite(site),
      fuel: true,
      mends: 'dagny',
      freight,
      solids,
      roofs,
      spots,
      beds,
    }),
    LAID.entry('larkspur', [{ x: site.x, z: site.z, heading: site.heading, ...matting, of: 'steel' }]),
  ],
});
