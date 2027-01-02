import { clamp, defineSim, noise1 } from '#kernel/index.ts';
import { HOUR, hourOf, hoursAt } from '#features/clock/api.ts';
import { driftOf, roughAt, valleyWind, Weather } from './api.ts';

/** Seconds of play between two looks at where the wind has got to. */
const STEP = 1;

export default defineSim({
  id: 'weather',
  requires: ['ground', 'clock'],
  states: [Weather],
  systems: [
    {
      id: 'weather.shift',
      phase: 'sense',
      every: STEP,
      run(world) {
        const s = world.state(Weather);
        s.drift = { ...driftOf(s, world.time), since: world.time };
        // The wind wanders a little as the day goes on. Whoever slept through the night wakes up to another one.
        const now = hoursAt(world);
        const { high } = s;
        for (let h = s.seen ?? now; h < now; h += STEP / HOUR) {
          const by = Math.min(STEP, (now - h) * HOUR);
          high.toward += noise1((h * HOUR) / 95, 21) * 0.004 * by;
          high.wind = clamp(high.wind + noise1((h * HOUR) / 70, 22) * 0.03 * by, 2, 8);
        }
        s.seen = now;
        valleyWind(s, high, hourOf(world));
        s.rough = roughAt(hourOf(world));
      },
    },
  ],
});
