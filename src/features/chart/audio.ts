import { burst, filter, hiss, mix as add, peak, RATE, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { inHand } from '#ui/aside.ts';

/** A feed bill is thick paper that has been folded often: it opens a fold at a time, and each one creaks before it gives. */
const folds = (at: readonly number[], seed: number): Samples => {
  const x = samples(0.75);
  const next = hiss(seed);
  for (const [i, from] of at.entries()) {
    const put = (t: number, loud: number, s: Samples): void => {
      add(x, s, loud, Math.round((from + t) * RATE));
    };
    for (let k = 0; k < 26; k++) {
      const t = 0.12 * (0.5 + 0.5 * next());
      put(
        t,
        (0.15 + 0.6 * Math.abs(next()) ** 2) * (0.4 + (5 * t) / 0.6),
        burst(0.02, seed + 40 * i + k, { from: 1100, to: 6500, dies: 0.003, rise: 0.0006 }),
      );
    }
    // It gives, and the air under it goes out.
    put(0.13, 1.1, burst(0.12, seed + 7 * i, { from: 180, to: 2600, dies: 0.022, rise: 0.003 }));
  }
  return peak(filter(x, 'high', 260, 0.7, false), 0.4);
};

/** The map as it is unfolded and put away. */
export default defineAudio({
  id: 'chart',
  sounds: { open: () => folds([0.01, 0.19, 0.4], 311), shut: () => folds([0.01, 0.16], 577) },
  create({ mix, sound }) {
    let up = false;
    return {
      frame() {
        const now = inHand.value === 'map';
        if (now === up) return;
        up = now;
        mix.shot(sound(up ? 'open' : 'shut'), { bus: 'ui', gain: up ? 0.4 : 0.32 });
      },
    };
  },
});
