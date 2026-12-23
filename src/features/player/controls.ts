import { defineControls } from '#input/feature.ts';
import './api.ts';
import { Aftermath } from './crash.ts';

export default defineControls({
  id: 'player',
  order: 10,
  create() {
    const aftermath = new Aftermath();
    return {
      frame({ dt, sim, world, input }) {
        if (aftermath.over(dt, world) && input.take('confirm')) sim.send('player:recover', {});
      },
    };
  },
});
