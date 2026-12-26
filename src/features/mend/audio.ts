import { burst, mix as add, peak, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';

/** A hammer on a panel of thin aluminium with a rib behind it. `pitch` is another spot on the same panel. */
const bang = (seed: number, pitch: number): Samples => {
  const x = samples(0.6);
  add(x, burst(0.05, seed, { from: 1200, to: 9000, dies: 0.0035 }), 0.8);
  add(x, burst(0.2, seed + 1, { from: 70, to: 420, dies: 0.028 }), 0.7);
  add(
    x,
    ring(
      0.58,
      [
        { hertz: 187, gain: 0.34, dies: 0.075 },
        { hertz: 431, gain: 0.5, dies: 0.085 },
        { hertz: 689, gain: 0.36, dies: 0.06 },
        { hertz: 1123, gain: 0.3, dies: 0.05 },
        { hertz: 1790, gain: 0.24, dies: 0.034 },
        { hertz: 2870, gain: 0.17, dies: 0.022 },
        { hertz: 4310, gain: 0.1, dies: 0.014 },
      ].map((t) => ({ ...t, hertz: t.hertz * pitch })),
    ),
    0.7,
  );
  return peak(x, 0.8);
};

/** Somebody hammering on your helicopter. */
export default defineAudio({
  id: 'mend',
  sounds: { bang: () => bang(811, 1), clank: () => bang(821, 1.31) },
  create(ctx) {
    const { mix, sound } = ctx;
    return {
      event(e) {
        if (e.type !== 'mend:blow') return;
        const { x, y, z } = e.data;
        mix.shot(sound(Math.random() < 0.7 ? 'bang' : 'clank'), {
          at: { x, y, z },
          near: 13,
          gain: 0.8 + 0.25 * Math.random(),
          speed: 0.94 + 0.12 * Math.random(),
          echo: 0.4,
        });
      },
    };
  },
});
