import { defineSim } from '#kernel/index.ts';
import { PEOPLE } from '#features/people/api.ts';
import { onSite, PLACES } from '#features/places/api.ts';
import { freight, solids, spots } from './layout.ts';
import site from './site.json' with { type: 'json' };

export default defineSim({
  id: 'sorrel',
  requires: ['people'],
  content: [
    PLACES.entry('sorrel', {
      name: 'places.sorrel',
      faction: 'hands',
      ...onSite(site),
      freight,
      solids,
      spots,
    }),
    PEOPLE.entry('maren', {
      figure: 'maren',
      size: 0.96,
      mass: 64,
      manner: 'folded',
      lives: { place: 'sorrel', home: 'clinic', meet: 'clinic-yard' },
    }),
    PEOPLE.entry('oleg', {
      figure: 'oleg',
      size: 1.03,
      mass: 88,
      manner: 'hips',
      lives: { place: 'sorrel', home: 'well', meet: 'pad-left' },
    }),
    PEOPLE.entry('yara', {
      figure: 'yara',
      size: 0.97,
      mass: 61,
      manner: 'folded',
      lives: { place: 'sorrel', home: 'well-side', meet: 'pad-back' },
    }),
  ],
});
