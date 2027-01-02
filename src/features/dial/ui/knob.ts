import { clamp, smoothstep } from '#kernel/index.ts';

/** Kilohertz a second that the needle moves when the knob is first pushed all the way, and after a while of that. */
const SLOW = 14;
const FAST = 170;
/** Seconds until it is as fast as that. */
const GATHERS = 1.6;
/** Where somebody is heard, one turns more carefully. */
const CAREFUL = 0.4;
/** So close to the middle of a station the fingers find the rest by themselves, that fast. */
const NEAR = 4;
const SETTLES = 3;

/** Turns pushes into turns of the knob: a touch for the last bit, and a long push for the way across. */
export class Knob {
  #held = 0;

  /**
   * Kilohertz to turn on by. `push` is -1 to 1, `off` how far the needle is beside the station it is nearest to, if there
   * is one that can be heard.
   */
  turn(push: number, off: number | undefined, dt: number): number {
    if (Math.abs(push) < 0.05) {
      this.#held = 0;
      if (off === undefined || Math.abs(off) > NEAR) return 0;
      return -clamp(off, -SETTLES * dt, SETTLES * dt);
    }
    this.#held += dt;
    const speed = SLOW + (FAST - SLOW) * smoothstep(0, GATHERS, this.#held);
    return Math.sign(push) * push * push * speed * (off === undefined ? 1 : CAREFUL) * dt;
  }

  rest(): void {
    this.#held = 0;
  }
}
