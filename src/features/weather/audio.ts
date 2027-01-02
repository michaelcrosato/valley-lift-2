import { damp, smoothstep, vec3 } from '#kernel/index.ts';
import { filter, level, mix as add, RATE, shape, sweep, whiteNoise, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { rushing } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { flowAt, Weather, windAt } from './api.ts';

/** Wind that has to squeeze between rocks: two or three voices that slide up and down and never settle on a note. */
const howl = (seed: number): Samples => {
  const seconds = 11;
  const w = (2 * Math.PI) / seconds;
  const voice = (hertz: number, q: number, own: number): Samples => {
    const x = sweep(
      whiteNoise(seconds, own),
      (i) => {
        const t = (i / RATE) * w;
        return hertz * (1 + 0.2 * Math.sin(2 * t + own) + 0.11 * Math.sin(5 * t + 2.3 * own));
      },
      q,
    );
    return shape(x, (t) => {
      const swell = 0.5 + 0.34 * Math.sin(3 * w * t + 1.7 * own) + 0.16 * Math.sin(7 * w * t + own);
      return swell * swell;
    });
  };
  const x = level(voice(292, 17, seed), 0.16);
  add(x, level(voice(437, 21, seed + 1), 0.11));
  add(x, level(voice(866, 13, seed + 2), 0.035));
  // The rush underneath it.
  return add(x, level(filter(filter(whiteNoise(seconds, seed + 3), 'low', 210), 'high', 60), 0.1));
};

/** Wind in the open, in the trees and between rocks: the same wind that moves the grass and the helicopter. */
export default defineAudio({
  id: 'weather',
  sounds: {
    air: () => {
      const one = (seed: number): Samples => {
        const seconds = 7;
        const x = filter(whiteNoise(seconds, seed), 'low', 340, 0.5);
        const leaves = filter(whiteNoise(seconds, seed + 1), 'band', 2300, 0.4);
        // Swells that come round again unnoticed.
        const w = (2 * Math.PI) / seconds;
        const swell = (t: number): number =>
          0.62 + 0.24 * Math.sin(w * t * 2 + seed) + 0.14 * Math.sin(w * t * 5 + 2 * seed);
        level(x, 0.16);
        level(leaves, 0.03);
        for (let i = 0; i < x.length; i++) x[i]! += leaves[i]!;
        return shape(x, swell);
      };
      return level([one(3), one(7)] as const, 0.14);
    },
    howl: () => level([howl(21), howl(31)] as const, 0.13),
  },
  create({ mix, sound }) {
    const air = mix.loop(sound('air'), mix.bus.world);
    const howling = mix.loop(sound('howl'), mix.bus.world);
    const wind = vec3();
    let haste = 0;
    return {
      reset() {
        haste = 0;
      },
      frame({ world, dt }) {
        if (dt === 0) return;
        windAt(wind, world, mix.ear);
        const speed = Math.hypot(wind.x, wind.z);
        // Hours that go by like seconds take their wind along.
        haste = damp(haste, rushing(world) ? 1 : 0, 4, dt);
        const swift = 1 + 0.55 * haste;
        air.set((0.1 + 0.42 * smoothstep(0.8, 8, speed)) * swift, (0.9 + 0.03 * speed) * swift, 0.5);
        const { closed, wall } = flowAt(world.state(Weather), world.use(Ground), mix.ear);
        // It rises with every gust.
        howling.set(
          0.6 * smoothstep(4.5, 10, speed) * Math.max(closed, wall * 0.6),
          0.72 + 0.034 * speed,
          0.4,
        );
      },
    };
  },
});
