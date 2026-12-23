import { clamp, defineSim, noise1 } from '#kernel/index.ts';
import { hourOf } from '#features/clock/api.ts';
import { driftOf, roughAt, Weather } from './api.ts';

export default defineSim({
  id: 'weather',
  requires: ['ground', 'clock'],
  states: [Weather],
  systems: [
    {
      id: 'weather.shift',
      phase: 'sense',
      every: 1,
      run(world, dt) {
        const s = world.state(Weather);
        s.drift = { ...driftOf(s, world.time), since: world.time };
        // The wind wanders a little either side of where it started.
        s.toward += noise1(world.time / 95, 21) * 0.004 * dt;
        s.wind = clamp(s.wind + noise1(world.time / 70, 22) * 0.03 * dt, 2, 8);
        s.rough = roughAt(hourOf(world));
      },
    },
  ],
});
