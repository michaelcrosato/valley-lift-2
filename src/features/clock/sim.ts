import { defineSim } from '#kernel/index.ts';
import { arrive, Clock, hoursAt, passTo } from './api.ts';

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
    {
      id: 'clock.strike',
      phase: 'story',
      every: 0.5,
      run(world) {
        const s = world.state(Clock);
        const halves = Math.floor(hoursAt(world) * 2);
        if (s.rush || halves <= s.struck) return;
        s.struck = halves;
        world.emit('clock:struck', { hour: (halves % 48) / 2 });
      },
    },
  ],
  commands: {
    'clock:pass'({ until }, world) {
      passTo(world, until);
    },
  },
});
