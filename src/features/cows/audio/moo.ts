import { lerp, smoothstep, TAU } from '#kernel/index.ts';
import {
  burst,
  filter,
  hiss,
  mix as add,
  peak,
  RATE,
  ring,
  samples,
  sweep,
  type Samples,
} from '#audio/dsp.ts';

interface Voice {
  readonly seconds: number;
  /** Hertz where it begins, at its highest, and where it ends. */
  readonly from: number;
  readonly top: number;
  readonly to: number;
  /** How far she opens her mouth, 0 to 1: with 0 it is only a hum. And when, as a part of the whole. */
  readonly open: number;
  readonly opens: number;
  /** How much of it breaks and rattles, 0 to 1. */
  readonly rough: number;
  readonly seed: number;
}

/**
 * A cow says "moo", and every child has it nearly right: she hums with her mouth shut, opens it on the way up, and closes
 * it again on the way down. Her throat is so long that it rings three times as low as ours.
 */
export const moo = ({ seconds, from, top, to, open, opens, rough, seed }: Voice): Samples => {
  const buzz = samples(seconds + 0.15);
  const next = hiss(seed);
  /** How high it is at each moment, and how far her mouth is open. */
  const pitch = (t: number): number =>
    lerp(lerp(from, top, smoothstep(0, 0.45, t)), to, smoothstep(0.55, 1, t));
  const mouth = (t: number): number =>
    open * smoothstep(opens, opens + 0.2, t) * lerp(1, 0.25, smoothstep(0.72, 1, t));
  const at = (i: number): number => Math.min(1, i / RATE / seconds);
  let phase = 0;
  let slow = 0;
  let twice = false;
  for (let i = 0; i < buzz.length; i++) {
    const t = at(i);
    slow += (next() - slow) * 0.0016;
    const before = phase;
    phase = (phase + (pitch(t) * (1 + 1.3 * slow)) / RATE) % 1;
    if (phase < before) twice = !twice;
    // The cords open slowly and slap shut. When she means it, every other time they do it harder, and that is the rattle.
    const pulse = phase < 0.66 ? (phase / 0.66) ** 2 : -1.5 * Math.exp(-(phase - 0.66) * 21);
    const breath = (0.05 + 0.14 * rough) * next() * (phase < 0.66 ? 1 : 0.15);
    const loud =
      smoothstep(0, 0.1, t) * smoothstep(1, 0.86, t) * lerp(0.55, 1, mouth(t) / Math.max(0.01, open));
    buzz[i] = (pulse - 0.2 + breath) * loud * (1 + (twice ? 0.5 : -0.5) * rough * smoothstep(0.2, 0.5, t));
  }
  const out = samples(seconds + 0.15);
  const rings = [
    [245, 470, 4.5, 1],
    [610, 905, 6, 0.85],
    [1290, 1420, 8, 0.45],
    [2150, 2260, 9, 0.2],
  ] as const;
  for (const [shut, wide, q, gain] of rings) {
    const voice = sweep(Float32Array.from(buzz), (i) => lerp(shut, wide, mouth(at(i))), q, false);
    // What is high about it only gets out through an open mouth.
    for (let i = 0; i < out.length; i++)
      out[i]! += voice[i]! * gain * (shut < 300 ? 1 : lerp(0.12, 1, mouth(at(i))));
  }
  // Through closed lips and a big wet nose comes the low end of it.
  const nose = filter(filter(buzz, 'low', 260, 0.8, false), 'high', 60, 0.7, false);
  for (let i = 0; i < out.length; i++) out[i]! += nose[i]! * lerp(0.6, 0.2, mouth(at(i)));
  return peak(out, 0.7);
};

/** Air out of two nostrils as wide as a fist, because something is not to her liking. */
export const huff = (seed: number): Samples => {
  const x = burst(0.7, seed, { from: 190, to: 2400, dies: 0.16, rise: 0.05 });
  // Her nostrils flutter.
  for (let i = 0; i < x.length; i++) x[i]! *= 0.72 + 0.28 * Math.sin((TAU * 27 * i) / RATE);
  add(x, burst(0.4, seed + 1, { from: 90, to: 420, dies: 0.07, rise: 0.02 }), 0.8);
  return peak(x, 0.6);
};

/** A tongue goes round a tuft of grass, and it comes off. Slower than with sheep, and more at a time. */
export const tear = (seed: number): Samples => {
  const x = samples(0.5);
  const next = hiss(seed);
  for (let k = 0; k < 14; k++)
    add(
      x,
      burst(0.12, seed + k, { from: 900 + 300 * next(), to: 4800, dies: 0.011 + 0.002 * k, rise: 0.004 }),
      0.3 + 0.7 * Math.sin((Math.PI * (k + 1)) / 15),
      Math.round((0.03 + 0.016 * k + 0.008 * next()) * RATE),
    );
  return peak(x, 0.5);
};
/** And then it goes round and round between two rows of teeth. */
export const chew = (seed: number): Samples => {
  const x = burst(0.34, seed, { from: 260, to: 1900, dies: 0.1, rise: 0.09 });
  add(
    x,
    burst(0.16, seed + 3, { from: 700, to: 3000, dies: 0.03, rise: 0.02 }),
    0.5,
    Math.round(0.11 * RATE),
  );
  return peak(x, 0.35);
};

/** A bell of cast brass as big as a boot. The clapper strikes it, and it sings on for a while. */
export const bell = (seed: number): Samples => {
  const next = hiss(seed);
  const tones = [
    [436, 0.55, 0.5],
    [687, 1, 0.42],
    [1048, 0.62, 0.3],
    [1466, 0.5, 0.2],
    [2120, 0.34, 0.11],
    [3010, 0.2, 0.06],
  ] as const;
  const x = ring(
    1.6,
    tones.flatMap(([hertz, gain, dies]) => {
      const a = hertz * (1 + 0.004 * next());
      // It is not quite round, so each tone is two that beat against each other.
      return [
        { hertz: a, gain, dies },
        { hertz: a * 1.0045, gain: gain * 0.5, dies: dies * 0.8 },
      ];
    }),
  );
  add(x, burst(0.02, seed, { from: 1800, to: 9000, dies: 0.0025 }), 0.35);
  return peak(x, 0.55);
};

/** A hoof with a hundredweight on it, in wet grass. */
export const tread = (seed: number): Samples => {
  const x = ring(0.3, [
    { hertz: 54, gain: 1, dies: 0.045 },
    { hertz: 97, gain: 0.5, dies: 0.025 },
  ]);
  add(x, burst(0.16, seed, { from: 250, to: 2100, dies: 0.03, rise: 0.008 }), 0.4);
  return peak(x, 0.5);
};

/** Chains and buckles, when half a ton under them throws itself about. */
export const rattle = (seed: number): Samples => {
  const x = samples(0.8);
  const next = hiss(seed);
  for (let k = 0; k < 15; k++) {
    const hertz = 1900 + 1500 * Math.abs(next());
    const link = ring(0.12, [
      { hertz, gain: 1, dies: 0.016 },
      { hertz: hertz * 1.63, gain: 0.7, dies: 0.011 },
      { hertz: hertz * 2.4, gain: 0.35, dies: 0.006 },
    ]);
    add(
      x,
      link,
      (0.35 + 0.65 * Math.abs(next())) * Math.exp(-k / 8),
      Math.round((0.01 + 0.036 * k + 0.012 * next()) * RATE),
    );
  }
  // The leather and the webbing take it up.
  add(x, burst(0.3, seed + 1, { from: 70, to: 600, dies: 0.05, rise: 0.006 }), 1.6);
  return peak(x, 0.6);
};
