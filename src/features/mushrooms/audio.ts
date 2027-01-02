import { burst, mix as add, peak, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import '#features/earshot/api.ts';

/**
 * A hazel stick against a tree that is thicker than a man: nothing rings but the stick, and that only for a moment. What
 * carries is the low part, which is the trunk. `deep` is how thick it sounds.
 */
const knock = (seed: number, deep: number): Samples => {
  const x = samples(0.5);
  add(x, burst(0.02, seed, { from: 900, to: 5200, dies: 0.0018, rise: 0.0002 }), 0.5);
  add(x, burst(0.09, seed + 50, { from: 220, to: 900, dies: 0.016, rise: 0.0006 }), 0.6);
  add(
    x,
    ring(0.5, [
      { hertz: 212 / deep, gain: 0.95, dies: 0.052 },
      { hertz: 418 / deep, gain: 0.7, dies: 0.034 },
      { hertz: 742 / deep, gain: 0.5, dies: 0.021 },
      { hertz: 1390, gain: 0.34, dies: 0.013 },
      { hertz: 2260, gain: 0.16, dies: 0.008 },
    ]),
    0.8,
  );
  return peak(x, 0.85);
};

export default defineAudio({
  id: 'mushrooms',
  sounds: {
    'knock-1': () => knock(941, 1),
    'knock-2': () => knock(942, 1.06),
    'knock-3': () => knock(943, 0.95),
  },
  create({ mix, sound }) {
    let last = 0;
    return {
      event(e) {
        if (e.type !== 'earshot:blow' || e.data.strikes !== 'knock') return;
        const { x, y, z } = e.data;
        last = (last + 1) % 3;
        mix.shot(sound(`knock-${(last + 1) as 1 | 2 | 3}`), {
          at: { x, y, z },
          // Across a whole valley, as long as nothing else makes a noise. The wood behind her gives some of it back.
          near: 120,
          reach: 1500,
          gain: 0.8 + 0.12 * Math.random(),
          speed: 0.98 + 0.04 * Math.random(),
          echo: 0.34,
        });
      },
    };
  },
});
