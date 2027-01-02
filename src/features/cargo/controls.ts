import { mine } from '#features/flight/api.ts';
import { defineControls } from '#input/feature.ts';

/** Something has gone over the rim of a pot aboard, or a pane has broken. One feels it as a small knock, and hears it. */
export default defineControls({
  id: 'cargo',
  create: () => ({
    event(e, input, world) {
      if (e.type === 'cargo:spilt' && mine(world, e.data))
        input.rumble(0, Math.min(0.6, 0.25 + 4 * e.data.lost), 110);
      if (e.type === 'cargo:broken' && mine(world, e.data)) input.rumble(0.3, 0.7, 90);
    },
  }),
});
