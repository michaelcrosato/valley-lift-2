import { playerCraft } from '#features/flight/api.ts';
import { defineControls } from '#input/feature.ts';
import './api.ts';

import { WAIT } from './crash.ts';

export default defineControls({
  id: 'player',
  order: 10,
  create: () => ({
    frame({ sim, world, input }) {
      const p = playerCraft(world);
      if (!p?.craft.wrecked || p.craft.since < WAIT) return;
      if (input.take('confirm')) sim.send('player:recover', {});
    },
  }),
});
