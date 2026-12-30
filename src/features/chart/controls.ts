import { defineControls } from '#input/feature.ts';
import { inHand } from '#ui/aside.ts';
import './api.ts';

export default defineControls({
  id: 'chart',
  order: 18,
  create: () => ({
    frame({ sim, input }) {
      if (!input.take('map')) return;
      const up = inHand.value === 'map';
      inHand.value = up ? undefined : 'map';
      if (!up) sim.send('chart:look', {});
    },
  }),
});
