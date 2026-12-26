import { defineControls } from '#input/feature.ts';
import './api.ts';

export default defineControls({
  id: 'lights',
  create: () => ({
    frame({ sim, input }) {
      if (input.take('lamp')) sim.send('lights:switch', {});
    },
  }),
});
