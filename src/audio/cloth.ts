import { smoothstep } from '#kernel/index.ts';
import {
  burst,
  filter,
  hiss,
  level,
  mix as add,
  RATE,
  ring,
  samples,
  shape,
  whiteNoise,
  type Samples,
} from './dsp.ts';
import type { Loop, Mixer, Spot } from './mixer.ts';

/** Slaps a second at the speed it was made in. */
const BEATS = 7;

/** Heavy canvas on ropes in a hard wind: it fills, goes slack and slaps, never twice the same. */
export const flapping = (seed: number): Samples => {
  const seconds = 5;
  const next = hiss(seed);
  const slaps = [0, 1, 2, 3].map((k) => {
    const x = ring(0.16, [
      { hertz: 74 + 17 * k, gain: 0.8, dies: 0.026 },
      { hertz: 171 + 38 * k, gain: 0.45, dies: 0.015 },
    ]);
    add(x, burst(0.14, seed + 1 + k, { from: 90, to: 900, dies: 0.017, rise: 0.003 }), 0.9);
    return add(x, burst(0.05, seed + 5 + k, { from: 1100, to: 6500, dies: 0.0055, rise: 0.0008 }), 0.38);
  });
  const x = samples(seconds);
  // How tight it is just now, for the rustle between the slaps.
  const tight = samples(seconds);
  const swell = shape(samples(0.2).fill(1), (t) => Math.sin((Math.PI * t) / 0.2) ** 2);
  const count = Math.round(BEATS * seconds);
  for (let k = 0; k < count; k++) {
    const at = Math.round((((k + 0.42 * next()) / count) * seconds + seconds) * RATE) % x.length;
    const hard = 0.3 + 0.7 * Math.abs(next()) ** 1.5;
    add(x, slaps[Math.floor((0.5 + 0.5 * next()) * 3.999)]!, hard, at, true);
    add(tight, swell, hard, at - Math.round(0.08 * RATE), true);
  }
  level(x, 0.1);
  const rustle = filter(filter(whiteNoise(seconds, seed + 9), 'band', 1700, 0.5), 'high', 500, 0.6);
  shape(rustle, (_, i) => 0.18 + tight[i]!);
  return level(add(x, level(rustle, 0.035)), 0.12);
};

/** m/s at which canvas begins to stir, and at which it does all it can. */
const STIRS = 2;
const FULL = 10;

/** How loud canvas is in so much wind, and how fast it beats. */
export const flaps = (speed: number): readonly [gain: number, pace: number] => {
  const k = smoothstep(STIRS, FULL, speed);
  return [0.9 * k ** 0.8, 0.72 + 0.5 * k];
};

/** One piece of canvas somewhere, which flaps as hard as the air over it blows. */
export class Cloth {
  readonly at: Spot;
  readonly #loop: Loop;
  readonly #pitch: number;

  /** `pitch` is lower for bigger pieces. */
  constructor(mix: Mixer, sound: AudioBuffer, pitch = 1) {
    this.at = mix.spot(9, 160);
    this.#loop = mix.loop(sound, this.at.in);
    this.#pitch = pitch;
  }

  /** How fast the air goes there: the wind, and what a rotor blows at it, each in m/s to the east and the south. */
  blow(wind: { x: number; z: number }, wash: { x: number; z: number }): void {
    const [gain, pace] = flaps(Math.hypot(wind.x + wash.x, wind.z + wash.z));
    this.#loop.set(gain, this.#pitch * pace, 0.12);
  }
}
