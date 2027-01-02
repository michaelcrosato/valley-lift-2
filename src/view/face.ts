import { Object3D } from 'three';
import { clamp, damp, hash2, noise1, smoothstep } from '#kernel/index.ts';

/** What moves in a face, as assets/people/body.py names it. */
export const FACE = ['jaw', 'lids', 'eye-l', 'eye-r'] as const;

/** How far eyes turn by themselves before the head has to: to a side, up and down, radians. */
const SIDE = 0.52;
const UP = 0.3;
const DOWN = 0.5;
/** How far the upper lids come down to close the eyes, and how much of a look downwards they go along with. */
const SHUT = 0.7;
const ALONG = 0.6;
/** Everybody blinks once in so many seconds. Lids fall faster than they rise. */
const EVERY = 3.7;
const FALLS = 0.07;
const RISES = 0.17;
/** Seconds somebody with nothing to look at looks at one thing, and how long eyes rest on one spot of it. */
const GLANCE = 2.7;
const REST = 0.9;
/** How far a jaw drops for the widest sound, radians. */
const OPENS = 0.12;

/** A way to look, in radians from straight ahead: to the left, and up. */
export interface Gaze {
  readonly turn: number;
  readonly nod: number;
}

/** The eyes, the lids and the jaw of somebody. All of it follows from the time, so a picture comes out the same twice. */
export class Face {
  /** In the order of FACE. */
  readonly parts = FACE.map(() => new Object3D());
  readonly #seed: number;
  #turn = 0;
  #nod = 0;
  #open = 0;

  constructor(seed: number) {
    this.#seed = seed;
  }

  /** Where they look who have nothing to look at: ahead, and now and then at something else. */
  idle(t: number): Gaze {
    const k = Math.floor(t / GLANCE);
    if (hash2(k, 1, this.#seed) < 0.4) return { turn: 0, nod: -0.04 };
    return { turn: 1.2 * (hash2(k, 2, this.#seed) - 0.5), nod: 0.36 * (hash2(k, 3, this.#seed) - 0.62) };
  }

  /**
   * `to` is where they look, `head` how far the head has come. `talks` and `squints` go from 0 to 1, and so does `opens`,
   * for a mouth that has something else to do. `heavy` is how much they want to sleep.
   */
  frame(
    dt: number,
    t: number,
    to: Gaze,
    head: Gaze,
    talks: number,
    squints: number,
    opens: number,
    heavy: number,
  ): void {
    const [jaw, lids, left, right] = this.parts as [Object3D, Object3D, Object3D, Object3D];
    // They never rest on one spot for long, and they jump there rather than glide.
    const k = Math.floor(t / REST);
    const turn = to.turn - head.turn + 0.05 * (hash2(k, 4, this.#seed) - 0.5);
    const nod = to.nod - head.nod + 0.03 * (hash2(k, 5, this.#seed) - 0.5);
    this.#turn = damp(this.#turn, clamp(turn, -SIDE, SIDE), 32, dt);
    this.#nod = damp(this.#nod, clamp(nod, -DOWN, UP), 32, dt);
    left.rotation.set(this.#nod, this.#turn, 0, 'YXZ');
    right.rotation.copy(left.rotation);

    const b = Math.floor(t / EVERY);
    const since = t - (b + 0.05 + 0.85 * hash2(b, 6, this.#seed)) * EVERY;
    const blink = smoothstep(0, FALLS, since) * (1 - smoothstep(FALLS + 0.03, FALLS + 0.03 + RISES, since));
    lids.rotation.x = -Math.max(
      SHUT * Math.max(blink, heavy),
      0.36 * squints,
      ALONG * Math.max(0, -this.#nod),
    );

    // One movement for every syllable, and a rest between words.
    const word = smoothstep(-0.35, 0.1, noise1(t * 1.5, 31 + this.#seed));
    const sound = 0.5 + 0.5 * clamp(noise1(t * 8.3, 32 + this.#seed) * 1.6, -1, 1);
    this.#open = damp(this.#open, Math.max(opens, talks * word * (0.1 + 0.9 * sound)), 24, dt);
    jaw.rotation.x = -OPENS * this.#open;
  }
}
