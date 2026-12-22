import { smoothstep, vec3 } from '#kernel/index.ts';
import { filter, level, shape, whiteNoise, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { windAt } from './api.ts';

/** Wind in the open and in the trees: the same wind that moves the grass and the helicopter. */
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
  },
  create({ mix, sound }) {
    const air = mix.loop(sound('air'), mix.bus.world);
    const wind = vec3();
    return {
      frame({ world, dt }) {
        if (dt === 0) return;
        windAt(wind, world, mix.ear);
        const speed = Math.hypot(wind.x, wind.z);
        air.set(0.1 + 0.42 * smoothstep(0.8, 8, speed), 0.9 + 0.03 * speed, 0.5);
      },
    };
  },
});
