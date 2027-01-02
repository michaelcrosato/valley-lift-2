import { burst, mix as add, peak, ring, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Body } from '#features/physics/api.ts';
import './api.ts';

/** A heavy switch in the roof panel, and the relay behind it. */
const clack = (seed: number, pitch: number): Samples => {
  const x = ring(0.16, [
    { hertz: 340 * pitch, gain: 0.9, dies: 0.011 },
    { hertz: 1180 * pitch, gain: 0.5, dies: 0.005 },
    { hertz: 2750 * pitch, gain: 0.25, dies: 0.0025 },
  ]);
  add(x, burst(0.02, seed, { from: 1800, to: 7000, dies: 0.0012, rise: 0.0003 }), 0.8);
  add(x, burst(0.03, seed + 1, { from: 300, to: 1500, dies: 0.004 }), 0.6, 2300);
  return peak(x, 0.6);
};

export default defineAudio({
  id: 'lights',
  sounds: { on: () => clack(831, 1), off: () => clack(834, 0.82) },
  create({ mix, sound, sim }) {
    return {
      event(e) {
        if (e.type !== 'lights:switched') return;
        const at = sim.world.get(e.data.craft, Body)?.p;
        if (at) mix.shot(sound(e.data.on ? 'on' : 'off'), { at, near: 12, gain: 0.45 });
      },
    };
  },
});
