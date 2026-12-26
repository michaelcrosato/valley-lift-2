import { burst, mix as add, peak, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import './api.ts';

/**
 * A steel pan held by its handle and struck on the bottom with a ladle. Its tones are not in tune with each other, and the
 * hand on the handle ends them soon. `rim` is how far from the middle it was hit: further out it is shriller.
 */
const clang = (seed: number, rim: number): Samples => {
  const x = samples(0.75);
  add(x, burst(0.03, seed, { from: 1500, to: 9000, dies: 0.0026, rise: 0.0003 }), 0.42);
  add(
    x,
    ring(0.75, [
      { hertz: 588, gain: 0.6 - 0.35 * rim, dies: 0.07 },
      { hertz: 1163, gain: 0.8 - 0.3 * rim, dies: 0.17 },
      { hertz: 1178, gain: 0.35, dies: 0.15 },
      { hertz: 1894, gain: 0.45 + 0.35 * rim, dies: 0.13 },
      { hertz: 2716, gain: 0.55, dies: 0.095 },
      { hertz: 3642, gain: 0.25 + 0.3 * rim, dies: 0.06 },
      { hertz: 5130, gain: 0.2 + 0.1 * rim, dies: 0.034 },
    ]),
    0.5,
  );
  return peak(x, 0.85);
};

export default defineAudio({
  id: 'earshot',
  sounds: { 'pan-1': () => clang(921, 0.1), 'pan-2': () => clang(922, 0.5), 'pan-3': () => clang(923, 0.9) },
  create({ mix, sound }) {
    let last = 0;
    return {
      event(e) {
        // A bell belongs to the place it hangs in.
        if (e.type !== 'earshot:blow' || e.data.strikes !== 'pan') return;
        const { x, y, z } = e.data;
        last = (last + 1 + Math.floor(Math.random() * 2)) % 3;
        mix.shot(sound(`pan-${(last + 1) as 1 | 2 | 3}`), {
          at: { x, y, z },
          // It carries further than it would: whoever flies has their ears open for it.
          near: 110,
          reach: 1300,
          gain: 0.72 + 0.18 * Math.random(),
          speed: 0.985 + 0.03 * Math.random(),
          echo: 0.12,
        });
      },
    };
  },
});
