import { damp, smoothstep, TAU } from '#kernel/index.ts';
import { filter, hiss, level, RATE, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { daily, hourOf, rushing } from '#features/clock/api.ts';
import { dinAt } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';

/** Seconds before it comes round again. */
const LONG = 9;

/** Crickets in a meadow, some near and most of them far away. Each has its own note and its own pace. */
const crickets = (seed: number): Samples => {
  const x = samples(LONG);
  const next = hiss(seed);
  for (let who = 0; who < 9; who++) {
    const hertz = 4050 + 520 * next();
    const near = 0.12 + 0.88 * Math.abs(next()) ** 3;
    // A whole number of chirps, so that the end fits the beginning.
    const chirps = Math.round(LONG / (0.62 + 0.24 * next()));
    const start = Math.abs(next());
    for (let k = 0; k < chirps; k++) {
      if (next() > 0.86) continue;
      const at = ((k + start + 0.05 * next()) / chirps) * x.length;
      for (let p = 0; p < 4; p++) {
        const from = Math.round(at + p * 0.029 * RATE);
        const n = Math.round(0.017 * RATE);
        for (let i = 0; i < n; i++)
          x[(((from + i) % x.length) + x.length) % x.length]! +=
            near * (0.55 + 0.15 * p) * Math.sin((Math.PI * i) / n) ** 2 * Math.sin((TAU * hertz * i) / RATE);
      }
    }
  }
  return filter(x, 'low', 6000, 0.5);
};

/** What sits in the grass, heard by whoever has switched the engine off on a mild evening. */
export default defineAudio({
  id: 'grass',
  sounds: { crickets: () => level([crickets(851), crickets(861)] as const, 0.05) },
  create({ mix, sound }) {
    const loop = mix.loop(sound('crickets'), mix.bus.world);
    // The night gets too cold for them.
    const when = daily([0, 0.25], [3, 0], [17.6, 0], [19, 1], [22, 0.75]);
    let calm = 0;
    let haste = 0;
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const { ear } = mix;
        const loud = dinAt(world, ear.x, ear.z) > 0.12;
        calm = damp(calm, loud ? 0 : 1, loud ? 3 : 0.25, dt);
        const high = ear.y - world.use(Ground).top(ear.x, ear.z);
        // Like a film that is run too fast.
        haste = damp(haste, rushing(world) ? 1 : 0, 5, dt);
        loop.set(0.5 * calm * when(hourOf(world)) * smoothstep(45, 6, high), 1 + 0.8 * haste);
      },
      reset() {
        calm = 0;
        haste = 0;
      },
    };
  },
});
