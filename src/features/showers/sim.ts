import { defineSim } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { AIR, HAZE } from '#features/weather/api.ts';
import { RAIN_TAKES } from '#world/weather.ts';
import { letRain, rainAt, rainsAt, Showers, tidyRain } from './api.ts';
import { burst } from './shower.ts';

export default defineSim({
  id: 'showers',
  requires: ['weather', 'clock'],
  states: [Showers],
  content: [
    AIR.entry('showers', (out, world, at, up) => {
      let rough = 0;
      for (const r of world.state(Showers).now) rough += burst(out, r, at.x, up, at.z);
      return rough;
    }),
    HAZE.entry('showers', (world, at) => RAIN_TAKES * rainAt(world, at.x, at.z)),
  ],
  systems: [
    {
      id: 'showers.move',
      phase: 'sense',
      every: 0.25,
      run(world) {
        const s = world.state(Showers);
        const hours = hoursAt(world);
        s.now = rainsAt(world, hours);
        if (s.own.length > 0) tidyRain(world, hours);
      },
    },
  ],
  commands: {
    'showers:add': (shower, world) => {
      letRain(world, shower);
    },
    'showers:none': ({ none }, world) => {
      world.state(Showers).none = none;
    },
  },
});
