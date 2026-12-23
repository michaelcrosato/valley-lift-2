import { burst, filter, hiss, level, mix as add, peak, RATE, samples, whiteNoise } from '#audio/dsp.ts';
import type { Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Ground } from '#features/ground/api.ts';

/** Dry stalks sliding over each other: many tiny clicks and scrapes, in gusts. */
const rustle = (seconds: number, seed: number, much: number): Samples => {
  const x = filter(filter(whiteNoise(seconds, seed), 'band', 3400, 0.5), 'high', 900);
  const gusts = level(filter(whiteNoise(seconds, seed + 1), 'low', 7), 0.45);
  for (let i = 0; i < x.length; i++) x[i]! *= Math.max(0.08, 0.5 + gusts[i]!);
  level(x, 0.05);
  const next = hiss(seed + 2);
  const bits = [0, 1, 2, 3].map((k) =>
    burst(0.03, seed + 3 + k, { from: 1400 + 700 * k, to: 6000 + 1500 * k, dies: 0.0014 + 0.0011 * k }),
  );
  for (let k = 0; k < seconds * much; k++) {
    const at = Math.floor((0.5 + 0.5 * next()) * (x.length - 1));
    const loud = 0.12 + 0.6 * Math.abs(next()) ** 3;
    add(x, bits[k % 4]!, loud * Math.max(0.1, 0.5 + gusts[at]!), at, true);
  }
  return x;
};

/** Hay that is being blown about. The skids going through a stack are felt as well as heard. */
export default defineAudio({
  id: 'countryside',
  sounds: {
    rustle: () => level(rustle(3.4, 310, 420), 0.12),
    flump: () => {
      const x = samples(1.1);
      add(x, peak(burst(0.5, 331, { from: 35, to: 260, dies: 0.055, rise: 0.012 }), 0.8));
      const dry = rustle(1.1, 340, 700);
      for (let i = 0; i < dry.length; i++) {
        const t = i / RATE;
        dry[i]! *= Math.min(1, t / 0.02) * Math.exp(-t / 0.24);
      }
      return peak(add(x, peak(dry, 0.6)), 0.85);
    },
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const spot = mix.spot(14, 260);
    const loop = mix.loop(sound('rustle'), spot.in);
    /** How much hay a second is coming off, near enough. */
    let going = 0;
    return {
      frame({ dt }) {
        going *= Math.exp(-dt / 0.35);
        loop.set(dt > 0 ? Math.min(1, Math.sqrt(going) * 0.9) : 0, 1, 0.08);
      },
      event(e) {
        if (e.type === 'countryside:loose') {
          const { x, z, lost, hit } = e.data;
          const y = ctx.sim.world.use(Ground).top(x, z) + 1;
          if (hit) {
            mix.shot(sound('flump'), {
              at: { x, y, z },
              near: 14,
              gain: 0.75 * Math.sqrt(lost),
              speed: 0.92 + Math.random() * 0.16,
            });
            return;
          }
          // It is heard where most of it is going.
          const share = lost / (going * 0.35 + lost);
          const { at } = spot;
          spot.place(at.x + (x - at.x) * share, at.y + (y - at.y) * share, at.z + (z - at.z) * share);
          going += lost / 0.35;
        } else if (e.type === 'countryside:ruined') {
          const { x, z } = e.data;
          const y = ctx.sim.world.use(Ground).top(x, z) + 0.5;
          mix.shot(sound('flump'), { at: { x, y, z }, near: 12, gain: 0.35, speed: 1.15 });
        }
      },
      reset() {
        going = 0;
      },
    };
  },
});
