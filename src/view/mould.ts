import { TAU } from '#kernel/index.ts';

/** Across, up and back, in metres. Whatever is made here looks along -z. */
export type P = readonly [x: number, y: number, z: number];
/** Something that view/solid.ts moves by itself: canvas that breathes in the breeze and beats under a rotor. */
export const CLOTH = 0.667;
/** What something is made of: its colour, which of the pictures in view/solid.ts lies on it, how rough it is, and how much metal. */
export interface Stuff {
  readonly colour: string;
  readonly surf: number;
  readonly rough: number;
  readonly metal?: number;
  /** How much of the sky it sees, 0 to 1. All of it, unless it says so. */
  readonly open?: number;
  readonly flag?: typeof CLOTH;
}
/** What the graphics card gets to see, in the way that models from Blender have it. */
export interface Shape {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly uv: Float32Array;
  readonly color: Float32Array;
  readonly surf: Float32Array;
  readonly index: Uint16Array;
}

/** One corner of a sheet: where it is, which way it looks, and what of the picture lies on it, in metres. */
export interface Corner {
  readonly p: P;
  readonly n: P;
  readonly u: number;
  readonly v: number;
}

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P, b: P): P => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: P): P => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const along = (a: P, u: P, s: number, v: P = [0, 0, 0], t = 0): P => [
  a[0] + u[0] * s + v[0] * t,
  a[1] + u[1] * s + v[1] * t,
  a[2] + u[2] * s + v[2] * t,
];

/** A smooth way through a few points, `per` steps from one to the next. */
export const curve = (points: readonly P[], per: number): P[] => {
  const out: P[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [b, c] = [points[i]!, points[i + 1]!];
    const [a, d] = [points[i - 1] ?? b, points[i + 2] ?? c];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const at = (n: 0 | 1 | 2): number =>
        b[n] +
        0.5 *
          t *
          (c[n] - a[n] + t * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + t * (3 * (b[n] - c[n]) + d[n] - a[n])));
      out.push([at(0), at(1), at(2)]);
    }
  }
  out.push(points.at(-1)!);
  return out;
};
/** Part of a circle round an axle, `from` and `to` in radians from straight ahead over the top to behind. */
export const arc = (middle: P, radius: number, from: number, to: number, steps: number): P[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [middle[0], middle[1] + radius * Math.sin(a), middle[2] - radius * Math.cos(a)];
  });

/** Puts tubes, plates, blocks and sheets together into one shape, for what cannot be a model because it has to fit where it is. */
export class Mould {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #uv: number[] = [];
  readonly #color: number[] = [];
  readonly #surf: number[] = [];
  readonly #index: number[] = [];

  #corner(p: P, n: P, u: number, v: number, s: Stuff): void {
    this.#position.push(...p);
    this.#normal.push(...n);
    this.#uv.push(u, v);
    const of = (at: number): number => parseInt(s.colour.slice(at, at + 2), 16) / 255;
    this.#color.push(of(1), of(3), of(5), s.open ?? 1);
    this.#surf.push(s.surf / 255, s.rough, s.metal ?? 0, s.flag ?? 0);
  }

  /** A sheet of so many rows of corners, seen from the side their normals are on. */
  sheet(rows: readonly (readonly Corner[])[], s: Stuff): this {
    const first = this.#position.length / 3;
    const wide = rows[0]!.length;
    for (const { p, n, u, v } of rows.flat()) this.#corner(p, n, u, v, s);
    for (let i = 0; i + 1 < rows.length; i++)
      for (let k = 0; k + 1 < wide; k++) {
        const [a, b, c, d] = [rows[i]![k]!, rows[i]![k + 1]!, rows[i + 1]![k]!, rows[i + 1]![k + 1]!];
        const o = first + i * wide + k;
        const looks = cross(sub(d.p, a.p), sub(c.p, b.p));
        const to: P = [a.n[0] + d.n[0], a.n[1] + d.n[1], a.n[2] + d.n[2]];
        if (dot(looks, to) >= 0) this.#index.push(o, o + 1, o + wide + 1, o, o + wide + 1, o + wide);
        else this.#index.push(o, o + wide + 1, o + 1, o, o + wide, o + wide + 1);
      }
    return this;
  }

  /** A flat piece with these corners, one after the other round it. It has to bulge everywhere. */
  #face(ring: readonly P[], n: P, s: Stuff): void {
    const first = this.#position.length / 3;
    const u = unit(sub(ring[1]!, ring[0]!));
    const v = cross(n, u);
    for (const p of ring) this.#corner(p, n, dot(p, u), dot(p, v), s);
    const turns = dot(cross(sub(ring[1]!, ring[0]!), sub(ring[2]!, ring[0]!)), n) >= 0;
    for (let k = 1; k + 1 < ring.length; k++)
      this.#index.push(first, first + (turns ? k : k + 1), first + (turns ? k + 1 : k));
  }

  /**
   * A pipe along points, as wide and as high there as `size` says: one number for a round one that stays the same. `up` is
   * the way in which it is high.
   */
  tube(
    path: readonly P[],
    size: number | readonly (readonly [wide: number, high: number])[],
    sides: number,
    s: Stuff,
    up: P = [0, 1, 0],
  ): this {
    const at = (i: number): readonly [number, number] => (typeof size === 'number' ? [size, size] : size[i]!);
    let far = 0;
    let side: P = [1, 0, 0];
    const rows = path.map((p, i) => {
      const before = path[Math.max(0, i - 1)]!;
      const t = unit(sub(path[Math.min(path.length - 1, i + 1)]!, before));
      if (i === 0) side = Math.abs(dot(t, up)) > 0.98 ? cross(t, [1, 0, 0.1]) : cross(t, up);
      // It bends without twisting.
      side = unit(along(side, t, -dot(side, t)));
      const high = cross(side, t);
      far += Math.hypot(...sub(p, before));
      const [w, h] = at(i);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const a = ((k + 0.5) / sides) * TAU;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        return {
          p: along(p, side, c * w, high, d * h),
          n: unit(along([0, 0, 0], side, c * Math.max(h, 1e-4), high, d * Math.max(w, 1e-4))),
          ...{ u: a * Math.max(w, h), v: far },
        };
      });
    });
    this.sheet(rows, s);
    const [a, b] = [rows[0]!, rows.at(-1)!];
    const ends = Math.hypot(...sub(path[0]!, path.at(-1)!)) > 1e-4;
    if (ends) {
      const ring = (r: typeof a): P[] => r.slice(0, sides).map(({ p }) => p);
      this.#face(ring(a), unit(sub(path[0]!, path[1]!)), s);
      this.#face(ring(b), unit(sub(path.at(-1)!, path.at(-2)!)), s);
    }
    return this;
  }

  /** Spins a line of points, each so far from the axle and so far to its right, about that axle. */
  spin(middle: P, line: readonly (readonly [radius: number, x: number])[], sides: number, s: Stuff): this {
    let far = 0;
    const rows = line.map(([r, x], i) => {
      const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
      far += i > 0 ? Math.hypot(r - a[0], x - a[1]) : 0;
      // The outside is on the left of the way the line goes.
      const [nr, nx] = [b[1] - a[1], a[0] - b[0]];
      return Array.from({ length: sides + 1 }, (_, k) => {
        const w = (k / sides) * TAU;
        const [c, d] = [Math.cos(w), Math.sin(w)];
        return {
          p: [middle[0] + x, middle[1] + r * d, middle[2] - r * c] as const,
          n: unit([nx, nr * d, -nr * c]),
          ...{ u: w * Math.max(...line.map(([q]) => q)), v: far },
        };
      });
    });
    this.sheet(rows, s);
    return this;
  }

  /** A strip of metal bent along points, `wide` across, with its middle `crown` higher than its edges. */
  strip(path: readonly P[], wide: number, crown: number, s: Stuff): this {
    const HALF = [-1, -0.55, 0, 0.55, 1];
    for (const inside of [false, true]) {
      let far = 0;
      const rows = path.map((p, i) => {
        const before = path[Math.max(0, i - 1)]!;
        const t = unit(sub(path[Math.min(path.length - 1, i + 1)]!, before));
        far += Math.hypot(...sub(p, before));
        const out = cross(t, [1, 0, 0]);
        const way = inside ? -1 : 1;
        return HALF.map((k) => ({
          p: along(p, out, -crown * k * k - (inside ? 0.0016 : 0), [1, 0, 0], (k * wide) / 2),
          n: unit(along([0, 0, 0], out, way, [1, 0, 0], (way * 4 * crown * k) / wide)),
          ...{ u: k * wide, v: far },
        }));
      });
      this.sheet(rows, s);
    }
    return this;
  }

  /** A plate from `x0` to `x1` with this outline, one corner after the other round it. */
  plate(outline: readonly (readonly [y: number, z: number])[], x0: number, x1: number, s: Stuff): this {
    const ring = (x: number): P[] => outline.map(([y, z]) => [x, y, z]);
    this.#face(ring(x0), [-1, 0, 0], s);
    this.#face(ring(x1), [1, 0, 0], s);
    // Which way round the corners go.
    const turns = outline.reduce((sum, [y, z], i) => {
      const [b, c] = outline[(i + 1) % outline.length]!;
      return sum + y * c - z * b;
    }, 0);
    const edge = [...outline, outline[0]!].map(([y, z], i) => {
      const [a, b] = [outline.at((i % outline.length) - 1)!, outline[(i + 1) % outline.length]!];
      const n = unit([0, (b[1] - a[1]) * Math.sign(turns), (a[0] - b[0]) * Math.sign(turns)]);
      return [x0, x1].map((x) => ({ p: [x, y, z] as const, n, u: x, v: y + z }));
    });
    this.sheet(edge, s);
    return this;
  }

  /** A block, turned about the way across by so many radians. */
  box(middle: P, size: P, s: Stuff, tilt = 0): this {
    const [c, d] = [Math.cos(tilt), Math.sin(tilt)];
    const axes: readonly P[] = [
      [1, 0, 0],
      [0, c, d],
      [0, -d, c],
    ];
    for (const [i, n] of axes.entries())
      for (const way of [-1, 1]) {
        const [u, v] = [axes[(i + 1) % 3]!, axes[(i + 2) % 3]!];
        const [a, b] = [size[(i + 1) % 3]! / 2, size[(i + 2) % 3]! / 2];
        const at = along(middle, n, (way * size[i]!) / 2);
        const ring = [
          [-a, -b],
          [a, -b],
          [a, b],
          [-a, b],
        ].map(([p, q]) => along(at, u, p!, v, q));
        this.#face(ring, [n[0] * way, n[1] * way, n[2] * way], s);
      }
    return this;
  }

  done(): Shape {
    return {
      position: new Float32Array(this.#position),
      normal: new Float32Array(this.#normal),
      uv: new Float32Array(this.#uv),
      color: new Float32Array(this.#color),
      surf: new Float32Array(this.#surf),
      index: new Uint16Array(this.#index),
    };
  }
}
