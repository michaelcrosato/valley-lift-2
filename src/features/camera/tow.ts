import type { Vec3 } from '#kernel/index.ts';

/** How quickly the camera catches up along the ground, and up and down, radians a second. */
const ALONG = 2.2;
const UP = 3;
/** It never falls behind by more than this, metres, whatever happens to the helicopter. */
const MOST = 3;
/** A gap this big between two frames is no flight. It was put somewhere else. */
const JUMP = 25;
const STEP = 1 / 60;

/**
 * The line between the helicopter and the camera behind it. It gives: a machine that pulls away gets further away, one
 * that brakes comes closer, one that leans into a turn slides to that side, and one that the wind shoves about moves in
 * the picture while the world stands still. That is where its weight can be seen. Hanging still or flying straight on, it
 * is exactly as long as it should be.
 */
export class Tow {
  /** How far the helicopter is from where the camera thinks it is, metres. */
  readonly lag: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #off: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #speed: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #last: Vec3 = { x: 0, y: 0, z: 0 };

  /** Starts again, following something at `p` that moves at `v`. */
  reset(p: Vec3, v: Vec3): void {
    for (const k of ['x', 'y', 'z'] as const) {
      this.lag[k] = this.#off[k] = 0;
      this.#speed[k] = v[k];
      this.#last[k] = p[k];
    }
  }

  /** `p` is where the helicopter is drawn in this frame, `v` how fast it moves. */
  step(p: Vec3, v: Vec3, dt: number): void {
    const last = this.#last;
    if (Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > JUMP) this.reset(p, v);
    if (dt <= 0) return;
    const n = Math.ceil(dt / STEP);
    const h = dt / n;
    let far = 0;
    for (const k of ['x', 'y', 'z'] as const) {
      const w = k === 'y' ? UP : ALONG;
      // Its speed as drawn, not as the simulation has it, or the two would shake against each other.
      const went = (p[k] - last[k]) / dt;
      for (let i = 0; i < n; i++) {
        this.#speed[k] += (w * w * this.#off[k] + 2 * w * (went - this.#speed[k])) * h;
        this.#off[k] += (went - this.#speed[k]) * h;
      }
      last[k] = p[k];
      far = Math.hypot(far, this.#off[k]);
    }
    // Short of the end of the line it gives less and less.
    const give = far > 1e-6 ? (MOST * Math.tanh(far / MOST)) / far : 1;
    for (const k of ['x', 'y', 'z'] as const) this.lag[k] = this.#off[k] * give;
  }
}
