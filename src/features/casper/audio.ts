import { burst, mix as add, peak, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Ground } from '#features/ground/api.ts';
import './api.ts';

/** Beech wood on two layers of wool with an arm inside: hardly any ring, and a dull end. */
const tap = (): Samples => {
  const x = samples(0.26);
  add(x, burst(0.16, 911, { from: 90, to: 620, dies: 0.03 }), 0.9);
  add(x, burst(0.03, 912, { from: 900, to: 3600, dies: 0.004 }), 0.35);
  add(
    x,
    ring(0.2, [
      { hertz: 338, gain: 0.5, dies: 0.028 },
      { hertz: 912, gain: 0.32, dies: 0.017 },
      { hertz: 1730, gain: 0.12, dies: 0.009 },
    ]),
    0.6,
  );
  return peak(x, 0.7);
};

export default defineAudio({
  id: 'casper',
  sounds: { tap },
  create({ mix, sound, sim }) {
    return {
      event(e) {
        if (e.type !== 'casper:spoon') return;
        const { x, z } = e.data;
        mix.shot(sound('tap'), {
          at: { x, y: sim.world.use(Ground).height(x, z) + 1.25, z },
          near: 7,
          gain: 0.8,
          speed: 0.94 + 0.12 * Math.random(),
        });
      },
    };
  },
});
