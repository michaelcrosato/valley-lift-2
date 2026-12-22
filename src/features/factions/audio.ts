import { burst, mix as add, peak, RATE, samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';

/** Metres a second. The flash would be seen long before. */
const SOUND = 343;

/** The war, a few ridges away. It is not after you today. */
export default defineAudio({
  id: 'factions',
  sounds: {
    gun: () => {
      const x = samples(4);
      add(x, peak(burst(1.6, 3, { from: 22, to: 95, dies: 0.26, rise: 0.012 }), 1));
      // Rolling away between the hills.
      for (const [at, gain] of [
        [0.42, 0.55],
        [0.81, 0.42],
        [1.5, 0.26],
        [2.2, 0.15],
      ] as const)
        add(
          x,
          peak(burst(1.8, 5 + at * 10, { from: 22, to: 74, dies: 0.36, rise: 0.09 }), 1),
          gain,
          Math.round(at * RATE),
        );
      return peak(x, 0.8);
    },
  },
  create({ mix, sound }) {
    let wait = 9;
    return {
      frame({ dt }) {
        if (dt === 0) return;
        wait -= dt;
        if (wait > 0) return;
        wait = 35 + Math.random() * 80;
        // A battery in the north east, and now and then the answer.
        const { ear } = mix;
        const heading = 0.5 + Math.random() * 0.9;
        const away = 3800 + Math.random() * 2500;
        const at = { x: ear.x + Math.sin(heading) * away, y: 500, z: ear.z - Math.cos(heading) * away };
        const shells = 1 + Math.floor(Math.random() * 4);
        for (let k = 0; k < shells; k++)
          mix.shot(sound('gun'), {
            at,
            near: 900,
            reach: 9000,
            gain: 0.75 * (0.6 + 0.4 * Math.random()),
            speed: 0.85 + Math.random() * 0.25,
            after: away / SOUND / 6 + k * (0.7 + Math.random() * 1.6),
          });
      },
      reset() {
        wait = 9;
      },
    };
  },
});
