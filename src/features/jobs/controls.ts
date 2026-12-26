import { defineControls } from '#input/feature.ts';
import { Jobs } from './api.ts';
import { paper } from './ui/card.ts';

export default defineControls({
  id: 'jobs',
  order: 20,
  create: () => ({
    frame({ sim, world, input }) {
      const { offer, active, slip } = world.state(Jobs);
      const up = paper.value;
      if (input.take('job'))
        paper.value = up ? undefined : slip ? 'slip' : offer ? 'offer' : active ? 'job' : undefined;
      if (up === 'offer' && offer) {
        if (input.take('confirm')) sim.send('jobs:accept', {});
        else if (input.take('back')) paper.value = undefined;
      } else if (up === 'slip' && slip) {
        if (input.take('confirm') || input.take('back')) sim.send('jobs:read', {});
      } else if (up === 'job' && (input.take('confirm') || input.take('back'))) paper.value = undefined;
      else if (up === undefined && offer && input.take('confirm')) paper.value = 'offer';
    },
  }),
});
