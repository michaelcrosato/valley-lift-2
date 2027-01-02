import { defineSim } from '#kernel/index.ts';
import { depot } from '#features/cargo/api.ts';
import { putBy, Stock } from './api.ts';

/** A crate that has been handed over counts, as far as it is still whole. */
export default defineSim({
  id: 'stock',
  requires: ['cargo'],
  states: [Stock],
  on: {
    'cargo:unloaded'({ crate, place, condition }, world) {
      const c = depot(world, place).find((q) => q.id === crate);
      if (c) putBy(world, place, c.kind, c.mass * condition);
    },
  },
});
