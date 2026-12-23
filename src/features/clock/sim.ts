import { defineSim } from '#kernel/index.ts';
import { Clock, hoursAt } from './api.ts';

/** What time it is. Everything that depends on the hour reads it from here: the light, the mist, what people do. */
export default defineSim({
  id: 'clock',
  states: [Clock],
  commands: {
    'clock:pass'({ until }, world) {
      const now = hoursAt(world);
      const wait = (((until - now) % 24) + 24) % 24;
      if (wait === 0) return;
      const s = world.state(Clock);
      s.hours = now + wait;
      s.since = world.time;
      world.emit('clock:passed', { hours: wait, hour: until });
    },
  },
});
