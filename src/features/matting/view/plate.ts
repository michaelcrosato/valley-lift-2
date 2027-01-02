import { BEATS, spotOn, type Loose } from '../sheets.ts';

/** Rows of corners along a sheet. Each has one on either side. */
export const ROWS = 17;
/** How stiff steel is, 1/s², and how soon it is still again, 1/s. Pressed down, or let go, it swings about five times a second. */
const STIFF = 1050;
const STILL = 7;
/** Under a rotor each beat takes it so far, as a share of how high it stands. */
const SHARE = 0.4;
/** Metres a second at which one end leaves the earth. */
export const JUMP = 4.5;
/** Steps a second for the sums, so that they do not run away. */
const STEP = 1 / 240;

/** The loose end of a sheet of steel: it springs, it rattles under a rotor, and it lies still under a boot. */
export class Plate {
  /** Metres it stands up just now. */
  high: number;
  /** m/s. */
  moves = 0;
  #late = 0;
  #time: number;

  constructor(high: number, seed: number) {
    this.high = high;
    this.#time = seed * 1.7;
  }

  /** `rests` is how high it stands by itself, `room` how much of that there is room for, and `wind` m/s from a rotor. */
  frame(dt: number, rests: number, room: number, wind: number): void {
    this.#late = Math.min(this.#late + dt, 0.1);
    const most = Math.min(room, 0.9);
    while (this.#late >= STEP) {
      this.#late -= STEP;
      this.#time += STEP;
      const t = this.#time * BEATS * Math.PI * 2;
      const gust = Math.min(1, wind / 8) * SHARE * rests * (Math.sin(t) + 0.6 * Math.sin(1.37 * t + 1));
      const pull = Math.min(rests + gust, most) - this.high;
      this.moves += (pull * STIFF - this.moves * STILL) * STEP;
      this.high += this.moves * STEP;
      if (this.high > most) {
        this.high = most;
        this.moves = Math.min(this.moves, 0);
      }
      if (this.high < 0) {
        this.high = 0;
        this.moves *= -0.25;
      }
    }
  }
}

/** Puts the corners of a sheet where they are when its loose end is so high, and says which way each looks. */
export const bent = (
  l: Loose,
  high: number,
  wide: number,
  position: Float32Array,
  normal: Float32Array,
): void => {
  for (let i = 0; i < ROWS; i++) {
    const s = i / (ROWS - 1);
    const [a, b] = [spotOn(l, s - 0.01, 0, high), spotOn(l, s + 0.01, 0, high)];
    const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    // Upright to its length, in the plane that stands on it.
    const flat = Math.hypot(dx, dz);
    const long = Math.hypot(flat, dy);
    const n = [(-dx / flat) * (dy / long), flat / long, (-dz / flat) * (dy / long)];
    for (const side of [0, 1]) {
      const p = spotOn(l, s, (side - 0.5) * wide, high);
      const k = (i * 2 + side) * 3;
      position.set([p.x, p.y, p.z], k);
      normal.set(n, k);
    }
  }
};
