import { clamp, clamp01, type Vec3 } from '#kernel/index.ts';
import { filter, hiss, level, mix as add, peak, RATE, samples, whiteNoise, type Samples } from './dsp.ts';
import type { Loop, Mixer, Spot } from './mixer.ts';

/** Bending waves in 4 mm of copper: metres a second for each square root of a hertz. */
const QUICK = 9.6;
/** The highest note anybody hears of it, Hz. */
const HIGHEST = 9000;

/** Seconds until a blow has come so many metres along a wire. The highest notes are there first. */
export const comes = (metres: number): number => metres / (QUICK * Math.sqrt(HIGHEST));

/**
 * A blow running along a wire. High notes travel faster than low ones in a stiff wire, so far away the knock has become a
 * whistle that dives, and it comes back from the next pole, and from the one after that.
 */
export const chirp = (seconds: number, metres: number, seed: number): Samples => {
  const x = samples(seconds);
  const next = hiss(seed);
  const rough = 0.02 * next();
  let phase = 0;
  const first = comes(metres);
  for (let i = 0; i < x.length; i++) {
    const t = first + i / RATE;
    const hertz = Math.max(70, (metres / (QUICK * t)) ** 2);
    phase += (2 * Math.PI * hertz * (1 + rough)) / RATE;
    // Low notes arrive spread out, and so more softly.
    const loud = Math.min(1, i / (0.0012 * RATE)) * (hertz / HIGHEST) ** 0.36 * Math.exp((-i / RATE) * 4.2);
    x[i] = Math.sin(phase) * loud * Math.min(1, (x.length - i) / 960);
  }
  return x;
};

/** The wind in which `hum` was made, m/s. */
const BLOWS = 8;
/** What a long wire has to offer around 400 Hz and its double and treble: note, and how loud. */
const NOTES = [
  [371, 0.6],
  [400, 1],
  [433, 0.7],
  [806, 0.3],
  [1213, 0.12],
] as const;

/**
 * Wind over a wire. Eddies come off it 0.2 × speed ÷ thickness times a second: 400 in a wind of 8 m/s and 4 mm of copper. A
 * long wire has notes of its own everywhere around that, and answers now with one and now with the next.
 */
export const hum = (seed: number): Samples => {
  const seconds = 7;
  const x = samples(seconds);
  for (const [k, [hertz, gain]] of NOTES.entries())
    // So narrow that what is left of the noise is a note that swells and fades.
    add(x, level(filter(whiteNoise(seconds, seed + k), 'band', hertz, hertz / 2), 0.2 * gain));
  return peak(x, 0.8);
};

/** A wire in the wind, heard from where it is nearest. */
export class Hum {
  readonly #spot: Spot;
  readonly #loop: Loop;
  readonly #gain: number;

  constructor(mix: Mixer, sound: AudioBuffer, o: { near: number; reach: number; gain: number }) {
    this.#spot = mix.spot(o.near, o.reach);
    this.#loop = mix.loop(sound, this.#spot.in);
    this.#gain = o.gain;
  }

  /** `wind` is what blows across it there, m/s. It takes very little: a pole beside a field is never quite silent. */
  frame(at: Readonly<Vec3>, wind: number): void {
    this.#spot.place(at.x, at.y, at.z);
    this.#loop.set(this.#gain * clamp01((wind - 0.4) / 7) ** 0.7, clamp(wind / BLOWS, 0.5, 1.8), 0.5);
  }

  quiet(): void {
    this.#loop.set(0);
  }
}
