import { smoothstep, type Vec3 } from '#kernel/index.ts';
import { level, samples, sweep, whiteNoise, type Samples } from './dsp.ts';
import type { Mixer } from './mixer.ts';

/** Seconds into the sound at which the thing itself goes by. */
const LEAD = 0.13;

/** Air between you and something that stands still, going past. */
export const whoosh = (seed: number): Samples => {
  const seconds = 0.46;
  const x = sweep(
    whiteNoise(seconds, seed),
    // Higher as it comes and lower as it goes.
    (i) => 620 * (1 - 0.42 * Math.tanh((i / 48000 - LEAD) / 0.05)),
    0.75,
    false,
  );
  const air = sweep(whiteNoise(seconds, seed + 1), () => 2300, 0.6, false);
  const out = samples(seconds);
  for (let i = 0; i < x.length; i++) {
    const t = i / 48000 - LEAD;
    const swell = Math.exp(-((t / (t < 0 ? 0.045 : 0.085)) ** 2));
    const ends = Math.min(1, i / 240, (x.length - 1 - i) / 960);
    out[i] = ends * swell * (x[i]! + 0.28 * air[i]!);
  }
  return level(out, 0.3);
};

/** Something upright that you can go past: a tree, a pole, the pillar of a bridge. */
export interface Upright {
  readonly x: number;
  readonly z: number;
  /** How high it reaches, and how far it sticks out from its middle. */
  readonly top: number;
  readonly wide: number;
}

export interface RushOptions {
  readonly gain?: number;
  /** 1 is a tree. Lower is something bigger. */
  readonly pitch?: number;
  /** Metres away at which it cannot be heard any more. */
  readonly reach?: number;
}

/**
 * Plays a rush of air whenever the ear goes past something close by. It needs no memory of what it has seen: a thing goes
 * by when it was ahead at the last look and is behind at this one.
 */
export class Rush {
  readonly #mix: Mixer;
  readonly #sound: AudioBuffer;
  readonly #o: Required<RushOptions>;
  #last: Vec3 | undefined;
  #quiet = 0;

  constructor(mix: Mixer, sound: AudioBuffer, o: RushOptions = {}) {
    this.#mix = mix;
    this.#sound = sound;
    this.#o = { gain: 0.7, pitch: 1, reach: 15, ...o };
  }

  /** Once a frame. `near` says what stands within so many metres of a spot. */
  frame(dt: number, near: (x: number, z: number, reach: number) => Iterable<Upright>): void {
    const { ear } = this.#mix;
    const last = this.#last;
    this.#last = { ...ear };
    this.#quiet -= dt;
    if (!last || dt <= 0) return;
    const dx = ear.x - last.x;
    const dz = ear.z - last.z;
    const moved = Math.hypot(dx, dz);
    const speed = moved / dt;
    // Anything faster than this is the camera being somewhere else.
    if (speed < 9 || speed > 120 || this.#quiet > 0) return;
    const { reach, gain, pitch } = this.#o;
    const ahead = speed * (LEAD / pitch);
    const [ux, uz] = [dx / moved, dz / moved];
    /** The closest on the left, and on the right. */
    const best: ({ t: Upright; loud: number } | undefined)[] = [undefined, undefined];
    for (const t of near(ear.x + ux * ahead, ear.z + uz * ahead, reach)) {
      const along = (t.x - ear.x) * ux + (t.z - ear.z) * uz - ahead;
      if (along > 0 || along + moved <= 0 || ear.y > t.top + 2) continue;
      const aside = (t.z - ear.z) * ux - (t.x - ear.x) * uz;
      const side = aside < 0 ? 0 : 1;
      const loud = smoothstep(reach, reach * 0.25, Math.abs(aside) - t.wide);
      if (loud > (best[side]?.loud ?? 0.02)) best[side] = { t, loud };
    }
    for (const b of best) {
      if (!b) continue;
      // A whole wood going past is one long rush, not a drum roll.
      this.#quiet = 0.055 / pitch;
      this.#mix.shot(this.#sound, {
        at: { x: b.t.x, y: ear.y, z: b.t.z },
        near: reach,
        gain: gain * b.loud * smoothstep(6, 34, speed),
        speed: pitch * (0.7 + speed / 90) * (0.92 + 0.16 * Math.random()),
      });
    }
  }

  reset(): void {
    this.#last = undefined;
  }
}
