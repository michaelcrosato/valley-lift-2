import {
  burst,
  filter,
  hiss,
  level,
  mix as add,
  peak,
  RATE,
  ring,
  samples,
  shape,
  sweep,
  whiteNoise,
} from '#audio/dsp.ts';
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

/** Cloth strikes the air, or something soft: a blow with hardly any pitch, and the weave hissing along behind it. */
const beat = (seed: number, dies: number): Samples => {
  const x = burst(0.35, seed, { from: 55, to: 380, dies: dies * 0.8, rise: 0.007 });
  return peak(add(x, burst(0.35, seed + 1, { from: 700, to: 3400, dies, rise: 0.005 }), 0.55), 1);
};
/** It is drawn through the air: from low to high and away. */
const swish = (seconds: number, seed: number): Samples => {
  const n = seconds * RATE;
  const x = sweep(whiteNoise(seconds, seed), (i) => 500 + 1900 * (i / n), 0.9, false);
  return peak(
    shape(x, (t) => Math.sin(Math.PI * Math.min(1, t / seconds)) ** 1.6),
    1,
  );
};
/** Two steel nuts meet. */
const clink = (seed: number): Samples => {
  const next = hiss(seed);
  const own = 1 + 0.12 * next();
  return ring(
    0.14,
    [4900, 7350, 9800, 12900].map((hertz, i) => ({
      hertz: hertz * own * (1 + 0.02 * next()),
      gain: 0.5 / (1 + 0.6 * i),
      dies: 0.028 / (1 + 0.7 * i),
    })),
  );
};
/** Cloth comes down over hay. The nuts in the corners of a hat strike each other on the way. */
const covers = (seconds: number, seed: number, nuts: readonly number[]): Samples => {
  const x = samples(seconds + 0.6);
  add(x, swish(seconds + 0.05, seed), 0.32);
  add(x, beat(seed + 1, 0.05), 0.8, Math.round(seconds * RATE));
  const dry = rustle(0.5, seed + 3, 500);
  add(
    x,
    peak(
      shape(dry, (t) => Math.min(1, t / 0.02) * Math.exp(-t / 0.12)),
      0.4,
    ),
    1,
    Math.round(seconds * RATE),
  );
  for (const [i, at] of nuts.entries()) add(x, clink(seed + 11 + i), 0.34 - 0.06 * i, Math.round(at * RATE));
  return peak(x, 0.8);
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
    hat: () => covers(0.28, 991, [0.02, 0.07, 0.15]),
    sheet: () => covers(0.42, 1011, []),
    // It beats faster than one can count, and then it is gone.
    away: () => {
      const x = samples(1);
      for (const [i, at] of [0, 0.06, 0.13, 0.215, 0.32, 0.45, 0.61].entries())
        add(x, beat(1031 + 2 * i, 0.028 + 0.004 * i), 0.9 * 0.8 ** i, Math.round(at * RATE));
      return peak(x, 0.8);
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
        } else if (e.type === 'countryside:covered' || e.type === 'countryside:bared') {
          const { x, y, z, what } = e.data;
          const off = e.type === 'countryside:bared';
          mix.shot(sound(off ? 'away' : what), {
            at: { x, y: y + 2, z },
            near: off ? 13 : 9,
            reach: 260,
            gain: off ? 0.7 : 0.45,
            speed: (what === 'sheet' ? 0.85 : 1) * (0.9 + Math.random() * 0.2),
          });
        }
      },
      reset() {
        going = 0;
      },
    };
  },
});
