import { clamp01, lerp, smoothstep, TAU } from '#kernel/index.ts';
import {
  filter,
  hiss,
  mix as add,
  peak,
  RATE,
  samples,
  whiteNoise,
  shape,
  type Samples,
} from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { CALL } from './api.ts';

/** A tube of 3.6 m has no other notes than these: so many times its lowest one, hertz. */
const LOWEST = 46.2;
/** Seconds in which she goes up from the first note to the second, and when. */
const STEP = { at: 1.5, long: 0.16 } as const;

/**
 * A long wooden horn. It is blown softly and then harder, and with that the upper partials come in, as in everything that is
 * blown with the lips. It goes from its fourth note up to the sixth, and holds that for as long as her breath lasts.
 */
const blow = (seconds: number, seed: number): Samples => {
  const x = samples(seconds);
  const chance = hiss(seed);
  let phase = 0;
  let wander = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    wander += (chance() * 0.5 - wander) * 0.00025;
    const k = smoothstep(STEP.at, STEP.at + STEP.long, t);
    // Every note is scooped up to from just below.
    const scoop = 1 - 0.035 * Math.exp(-t / 0.09) - 0.02 * k * Math.exp(-Math.max(0, t - STEP.at) / 0.1);
    const shakes = 1 + 0.0035 * Math.sin(TAU * 4.6 * t) * smoothstep(2.4, 3.6, t);
    phase += (TAU * LOWEST * lerp(4, 6, k) * scoop * shakes * (1 + wander * 0.4)) / RATE;
    const much = Math.min(smoothstep(0, 0.28, t), smoothstep(seconds - 0.25, seconds - 1.5, t));
    // Between the two notes the lips let go for a moment.
    const gap = 1 - 0.45 * Math.exp(-(((t - STEP.at - 0.03) / 0.06) ** 2));
    const hard = much * (0.62 + 0.38 * smoothstep(1.4, 3.2, t));
    let y = 0;
    for (let n = 1; n <= 9; n++)
      y += Math.sin(phase * n + n * 0.7) * Math.exp(-(n - 1) * lerp(1.15, 0.46, clamp01(hard)));
    x[i] = y * much * gap * (0.7 + 0.3 * hard);
  }
  // Breath, and wood around it.
  const breath = shape(
    filter(whiteNoise(seconds, seed + 1), 'band', 900, 0.8),
    (t) => 0.05 * smoothstep(0, 0.2, t) * smoothstep(seconds, seconds - 1.2, t),
  );
  add(x, breath);
  return peak(filter(x, 'low', 2600, 0.6), 0.9);
};

/** Her horn. On a still evening one hears it as far as the pad of Sorrel, and the cliff answers. */
export default defineAudio({
  id: 'arnica',
  sounds: { call: () => blow(CALL.long, 941) },
  create({ mix, sound }) {
    /** Calls that are still to come, and seconds until the next one. */
    let left = 0;
    let wait = 0;
    let at = { x: 0, y: 0, z: 0 };
    return {
      event(e) {
        if (e.type !== 'arnica:horn') return;
        const { calls, x, y, z } = e.data;
        left = calls;
        wait = 0;
        at = { x, y, z };
      },
      frame({ dt }) {
        if (left === 0 || dt === 0) return;
        wait -= dt;
        if (wait > 0) return;
        left--;
        wait = CALL.every;
        mix.shot(sound('call'), {
          at,
          near: 130,
          reach: 3200,
          gain: 0.8,
          speed: 0.995 + 0.01 * Math.random(),
          echo: 0.5,
        });
      },
      reset() {
        left = 0;
      },
    };
  },
});
