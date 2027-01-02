import { lerp, smoothstep, TAU } from '#kernel/index.ts';
import { burst, filter, hiss, mix as add, peak, RATE, samples, type Samples } from '#audio/dsp.ts';

interface Bark {
  readonly seconds: number;
  /** Hertz in the middle of it, where it is highest. */
  readonly top: number;
  /** How hoarse it is, 0 to 1. */
  readonly hoarse: number;
  readonly seed: number;
}

/** What its mouth does to it: at which pitches it rings, how wide, and how loud. It snaps open and shut again. */
const RINGS = [
  [640, 170, 1],
  [1350, 260, 0.8],
  [2500, 420, 0.5],
  [3900, 700, 0.22],
] as const;

/**
 * One bark. The voice jumps up and falls down again within a sixth of a second, and is so loud that it breaks: every
 * other beat of it comes a little late.
 */
export const woof = ({ seconds, top, hoarse, seed }: Bark): Samples => {
  const voice = samples(seconds + 0.12);
  const next = hiss(seed);
  let phase = 0;
  let beats = 0;
  let rough = 0;
  for (let i = 0; i < voice.length; i++) {
    const t = i / RATE / seconds;
    rough += (next() - rough) * 0.02;
    const pitch =
      top * lerp(0.62, 1, Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.7)) * (1 + 2.2 * hoarse * rough);
    phase += pitch / RATE;
    if (phase >= 1) {
      phase -= 1;
      beats++;
    }
    const late = beats % 2 === 0 ? 1 : 1 - 0.45 * hoarse;
    const pulse = phase < 0.55 ? (phase / 0.55) ** 2 : -1.5 * Math.exp(-(phase - 0.55) * 22);
    const breath = (0.18 + 0.5 * hoarse) * next();
    const loud = smoothstep(0, 0.07, t) * Math.exp(-2.6 * Math.max(0, t - 0.32)) * smoothstep(1.25, 0.85, t);
    voice[i] = ((pulse - 0.16) * late + breath) * loud;
  }
  const out = samples(seconds + 0.12);
  for (const [hertz, wide, gain] of RINGS)
    add(out, filter(Float32Array.from(voice), 'band', hertz, hertz / wide, false), gain);
  // A dog is not only a mouth. There is a chest behind it.
  add(out, filter(voice, 'low', 330, 0.9, false), 0.5);
  return peak(out, 0.8);
};

/** A whine through a shut mouth: it wants something, and has been told not to ask. */
export const whine = (seconds: number, seed: number): Samples => {
  const x = samples(seconds);
  const next = hiss(seed);
  let phase = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / x.length;
    const pitch = 720 + 420 * Math.sin(Math.PI * t ** 0.8) + 14 * Math.sin(TAU * 11 * (i / RATE));
    phase += (TAU * pitch) / RATE;
    const loud = smoothstep(0, 0.2, t) * smoothstep(1, 0.6, t);
    x[i] = (Math.sin(phase) + 0.22 * Math.sin(2 * phase) + 0.05 * next()) * loud;
  }
  return peak(x, 0.4);
};

/** Breath in and out through an open mouth, four and a half times a second, for as long as a loop. */
export const pant = (breaths: number, seed: number): Samples => {
  const long = 1 / 4.5;
  const x = samples(breaths * long);
  for (let k = 0; k < breaths * 2; k++) {
    const out = k % 2 === 0;
    const range = out ? { from: 500, to: 2600 } : { from: 1100, to: 4200 };
    add(
      x,
      burst(long * 0.6, seed + k, { ...range, dies: 0.035, rise: 0.03 }),
      out ? 1 : 0.55,
      Math.round(k * 0.5 * long * RATE),
      true,
    );
  }
  return peak(x, 0.4);
};

/** It shakes itself: two ears that slap against a head, and a coat full of water. */
export const flap = (seconds: number, seed: number): Samples => {
  const x = samples(seconds + 0.1);
  const next = hiss(seed);
  // Fast at first, and slower at the end.
  let k = 0;
  for (let t = 0.03; t < seconds; t += 1 / lerp(27, 17, t / seconds)) {
    const loud = Math.sin(Math.PI * Math.min(1, (t / seconds) * 1.3 + 0.12)) ** 0.5;
    add(
      x,
      burst(0.05, seed + ++k, { from: 240, to: 1500, dies: 0.009, rise: 0.002 }),
      loud,
      Math.round((t + 0.002 * next()) * RATE),
    );
    add(
      x,
      burst(0.07, seed + k + 90, { from: 2500, to: 9000, dies: 0.02, rise: 0.008 }),
      0.3 * loud,
      Math.round(t * RATE),
    );
  }
  return peak(x, 0.6);
};

/** Claws on a steel plank. */
export const tick = (seed: number): Samples => {
  const x = samples(0.06);
  add(x, burst(0.03, seed, { from: 2600, to: 9000, dies: 0.003 }), 1);
  add(x, burst(0.03, seed + 1, { from: 2600, to: 7000, dies: 0.003 }), 0.6, Math.round(0.011 * RATE));
  add(x, burst(0.05, seed + 2, { from: 160, to: 500, dies: 0.01 }), 0.5);
  return peak(x, 0.4);
};
