import { burst, filter, hiss, mix as add, peak, RATE, ring, samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';

/** Paper: jobs come on a sheet from a pad and are paid with a rubber stamp. */
export default defineAudio({
  id: 'jobs',
  sounds: {
    paper: () => {
      const x = samples(0.5);
      const next = hiss(91);
      // A sheet turns in dozens of tiny creases.
      for (let k = 0; k < 60; k++) {
        const t = 0.02 + 0.4 * (0.5 + 0.5 * next());
        const loud = Math.sin((Math.PI * t) / 0.44) * (0.2 + 0.8 * Math.abs(next()) ** 2);
        add(
          x,
          burst(0.02, 100 + k, { from: 1500, to: 8000, dies: 0.0025, rise: 0.0006 }),
          loud,
          Math.round(t * RATE),
        );
      }
      return peak(filter(x, 'high', 900, 0.7, false), 0.4);
    },
    stamp: () =>
      peak(
        add(
          peak(burst(0.3, 95, { from: 60, to: 1200, dies: 0.018, rise: 0.001 }), 0.8),
          ring(0.3, [
            { hertz: 132, gain: 0.9, dies: 0.04 },
            { hertz: 287, gain: 0.4, dies: 0.025 },
          ]),
        ),
        0.8,
      ),
  },
  create({ mix, sound }) {
    return {
      event(e) {
        if (e.type === 'jobs:offered') mix.shot(sound('paper'), { bus: 'ui', gain: 0.5 });
        else if (e.type === 'jobs:accepted') mix.shot(sound('stamp'), { bus: 'ui', gain: 0.4, speed: 1.1 });
        else if (e.type === 'jobs:paid') {
          mix.shot(sound('paper'), { bus: 'ui', gain: 0.45 });
          mix.shot(sound('stamp'), { bus: 'ui', gain: 0.6, after: 0.55 });
        }
      },
    };
  },
});
