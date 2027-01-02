import { clamp, noise1, smoothstep, vec3, type Vec3 } from '#kernel/index.ts';

/** So many pieces of wool, and how long each of them is, metres. Two spans, less the knot. */
export const PIECES = 8;
export const PIECE = 0.042;
/** Half as thick as it is, and half as wide as the bar between the two panes, which stands out a little. */
const THIN = 0.0036;
const BAR = { wide: 0.02, out: 0.021 } as const;
/** Where it is stuck on: on your own pane, beside that bar, which would hide it from you. And as high as hands are. */
export const KNOT = { x: 0.14, y: 0.1 } as const;

const STEP = 1 / 120;
const PULLS = 8;
/** What a wind of 1 m/s does to wool, m/s², and the most that any wind does. And how much of its speed it loses, 1/s. */
const LIGHT = 1.5;
const MOST = 340;
const LAZY = 11;
/** How lively it is in the stream, as a share of it. */
const LIVELY = 0.17;

/**
 * How far forward the windscreen of a Heron is, `x` metres off its middle and `y` up, in the craft's axes. Measured on its
 * model: within two centimetres for as far as the wool gets.
 */
export const screenAt = (x: number, y: number): number => {
  const u = y - 0.1;
  const w = x * x;
  const pane =
    -3.5632 +
    u * (1.7375 + u * (0.2682 + u * (-2.1927 + 2.7821 * u))) +
    w * (0.8967 - 0.6051 * u - 1.4274 * w);
  return pane - BAR.out * (1 - smoothstep(BAR.wide, 2 * BAR.wide, Math.abs(x)));
};

/** Which way is out of the glass there. */
const out = vec3();
const outOf = (x: number, y: number): Vec3 => {
  const e = 0.01;
  out.x = (screenAt(x + e, y) - screenAt(x - e, y)) / (2 * e);
  out.y = (screenAt(x, y + e) - screenAt(x, y - e)) / (2 * e);
  out.z = -1;
  const long = Math.hypot(out.x, out.y, out.z);
  out.x /= long;
  out.y /= long;
  out.z /= long;
  return out;
};

/** A piece of wool on a windscreen, in the craft's axes. It is only for the eye, and for whoever flies by it. */
export class Wool {
  readonly points: Vec3[] = Array.from({ length: PIECES + 1 }, () => vec3());
  readonly #was: Vec3[] = this.points.map(() => vec3());
  #owed = 0;
  #time = 0;

  constructor() {
    this.hangs();
  }

  /** As it hangs when nothing has moved for a while. */
  hangs(): void {
    for (const [i, p] of this.points.entries()) {
      // Down over the nose, which is as steep as the glass is flat.
      p.x = KNOT.x + i * 0.0004;
      p.y = KNOT.y - i * PIECE * 0.5;
      p.z = screenAt(p.x, p.y) - THIN;
      Object.assign(this.#was[i]!, p);
    }
  }

  /** `air` is how the air goes past the nose, m/s, and `down` which way is down, both in the craft's axes. */
  frame(dt: number, air: Readonly<Vec3>, down: Readonly<Vec3>): void {
    this.#owed = Math.min(this.#owed + dt, 0.1);
    for (; this.#owed >= STEP; this.#owed -= STEP) this.#step(air, down);
  }

  #step(air: Readonly<Vec3>, down: Readonly<Vec3>): void {
    this.#time += STEP;
    const speed = Math.hypot(air.x, air.y, air.z);
    const push = speed < 1e-3 ? 0 : Math.min(MOST, LIGHT * speed * speed) / speed;
    const keeps = Math.exp(-LAZY * STEP);
    for (const [i, p] of this.points.entries()) {
      if (i === 0) continue;
      const was = this.#was[i]!;
      const [vx, vy, vz] = [(p.x - was.x) * keeps, (p.y - was.y) * keeps, (p.z - was.z) * keeps];
      Object.assign(was, p);
      // The air cannot go through the glass: it runs up along it. That it also parts to the left and right of the middle is
      // left out, or the wool would lean a little in clean flight, and one could not go by it.
      const n = outOf(p.x, p.y);
      const into = Math.min(0, air.y * n.y + air.z * n.z);
      // And it does not run smoothly. The end of the wool has the most of that.
      const t = this.#time * (4 + 0.45 * speed);
      const wags = (LIVELY * speed * i) / PIECES;
      const aside = noise1(t - i * 0.7) * wags;
      const off = noise1(t * 0.8 - i * 0.6 + 50) * wags * 0.5;
      p.x += vx + ((air.x + aside) * push + down.x * 9.81) * STEP * STEP;
      p.y += vy + ((air.y - n.y * into + off) * push + down.y * 9.81) * STEP * STEP;
      p.z += vz + ((air.z - n.z * into) * push + down.z * 9.81) * STEP * STEP;
    }
    const knot = this.points[0]!;
    for (let k = 0; k < PULLS; k++) {
      for (let i = 1; i <= PIECES; i++) {
        const [a, b] = [this.points[i - 1]!, this.points[i]!];
        const [x, y, z] = [b.x - a.x, b.y - a.y, b.z - a.z];
        const d = Math.hypot(x, y, z) || 1e-6;
        const k2 = (d - PIECE) / d / (i === 1 ? 1 : 2);
        b.x -= x * k2;
        b.y -= y * k2;
        b.z -= z * k2;
        if (i === 1) continue;
        a.x += x * k2;
        a.y += y * k2;
        a.z += z * k2;
      }
      knot.x = KNOT.x;
      knot.y = KNOT.y;
      for (const p of this.points)
        p.z = Math.min(p.z, screenAt(clamp(p.x, -0.45, 0.45), clamp(p.y, -0.3, 0.5)) - THIN);
    }
  }
}

/** How much of the wind under a rotor there is at the nose: all of it in a hover, and none once one flies out of it. */
const WASH = 7.5;
export const washAt = (rotor: number, speed: number): number =>
  WASH * rotor * rotor * (1 - smoothstep(7, 19, speed));
