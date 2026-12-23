import { ACTIONS } from '#input/bindings.ts';
import { defineControls } from '#input/feature.ts';
import { resting } from './api.ts';
import { offered } from './ui/shared.ts';

/** Everything but the way to the menu. */
const ANY = ACTIONS.filter((a) => a !== 'pause');

export default defineControls({
  id: 'rest',
  // Before everybody else: whoever wakes up with a finger on the button has not started the engine.
  order: 5,
  create: () => ({
    frame({ sim, world, input }) {
      if (resting(world)) {
        if (ANY.filter((a) => input.take(a)).length > 0) sim.send('rest:stop', {});
      } else if (offered.value && input.take('rest')) sim.send('rest:begin', {});
    },
  }),
});
