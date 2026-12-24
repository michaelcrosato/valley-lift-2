import { defineSim } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { AIR, HAZE } from '#features/weather/api.ts';
import { BACK, rainAt, rainsAt, Showers } from './api.ts';
import { burst } from './shower.ts';

/** The share of light that the hardest rain takes with every metre: one sees 700 metres then. */
const VEIL = 0.0055;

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
    HAZE.entry('showers', (world, at) => VEIL * rainAt(world, at.x, at.z)),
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
        // Its puddles outlive it.
        if (s.own.length > 0) s.own = s.own.filter((o) => o.from + o.lasts > hours - BACK);
      },
    },
  ],
  commands: {
    'showers:add': (shower, world) => {
      world.state(Showers).own.push(shower);
    },
    'showers:none': ({ none }, world) => {
      world.state(Showers).none = none;
    },
  },
});
