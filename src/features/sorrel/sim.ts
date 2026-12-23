import { defineSim } from '#kernel/index.ts';
import { onSite, PLACES } from '#features/places/api.ts';
import { freight, solids } from './layout.ts';
import site from './site.json' with { type: 'json' };

export default defineSim({
  id: 'sorrel',
  content: [
    PLACES.entry('sorrel', {
      name: 'places.sorrel',
      faction: 'hands',
      ...onSite(site),
      freight,
      solids,
    }),
  ],
});
