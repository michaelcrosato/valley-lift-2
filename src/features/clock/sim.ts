import { defineSim } from '#kernel/index.ts';
import { arrive, Clock, passTo } from './api.ts';

/** What time it is. Everything that depends on the hour reads it from here: the light, the mist, what people do. */
export default defineSim({
  id: 'clock',
  states: [Clock],
  milestones: ['clock:passed'],
  systems: [
    {
      id: 'clock.rush',
      phase: 'sense',
      run(world) {
        const { rush, since } = world.state(Clock);
        if (rush && world.time - since >= rush.lasts) arrive(world);
      },
    },
  ],
  commands: {
    'clock:pass'({ until }, world) {
      passTo(world, until);
    },
  },
});
