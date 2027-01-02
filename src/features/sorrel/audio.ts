import { siteSpot } from '#world/site.ts';
import { level, ring } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import '#features/earshot/api.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES, townOf } from '#features/places/api.ts';
import { things } from './layout.ts';

const BELL = 392;

/** Sorrel rings the bell in its tower when a delivery is safe, and for whoever cannot see the town for fog. */
export default defineAudio({
  id: 'sorrel',
  sounds: {
    // The tones of a cast bell are not a chord: the minor third is what makes it sound like one.
    bell: () =>
      level(
        ring(5.5, [
          { hertz: BELL * 0.5, gain: 0.55, dies: 2.6 },
          { hertz: BELL, gain: 0.8, dies: 1.5 },
          { hertz: BELL * 1.003, gain: 0.35, dies: 1.4 },
          { hertz: BELL * 1.19, gain: 0.7, dies: 1.1 },
          { hertz: BELL * 1.5, gain: 0.35, dies: 0.7 },
          { hertz: BELL * 2, gain: 0.75, dies: 0.62 },
          { hertz: BELL * 2.52, gain: 0.3, dies: 0.32 },
          { hertz: BELL * 3.01, gain: 0.24, dies: 0.24 },
          { hertz: BELL * 4.17, gain: 0.15, dies: 0.12 },
        ]),
        0.12,
      ),
  },
  create({ mix, sound, sim }) {
    const { world } = sim;
    const place = world.content(PLACES).get('sorrel')!;
    const { x, z } = things.find((t) => t.what === 'tower')!;
    const at = siteSpot(place, world.use(Ground).height(place.x, place.z) + 15, x, z);
    return {
      event(e) {
        // It is heard further off than it would be, because somebody is listening for it.
        if (e.type === 'earshot:blow' && e.data.strikes === 'bell' && e.data.place === 'sorrel')
          mix.shot(sound('bell'), { at, near: 130, reach: 1800, gain: 0.5, echo: 0.25 });
        if (e.type !== 'jobs:paid' || townOf(world, e.data.slip.job.to) !== 'sorrel') return;
        for (let k = 0; k < 5; k++)
          mix.shot(sound('bell'), {
            at,
            near: 45,
            reach: 1800,
            gain: 0.5,
            after: 1.6 + k * 1.75,
            echo: 0.35,
          });
      },
    };
  },
});
