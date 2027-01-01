import { hash2 } from '#kernel/index.ts';

/** One ring of points: where its middle is, half as wide and half as high as it is. */
export type Ring = readonly [x: number, y: number, z: number, wide: number, high: number];
/** Rings one behind the other with a skin over them, closed at both ends. */
export interface Tube {
  readonly rings: readonly Ring[];
  readonly sides: number;
  /** How lumpy it is, metres. */
  readonly lumps?: number;
  /**
   * How much further out than on an ellipse its skin lies, 1 for none: in this direction, 0 to one side and a quarter
   * turn to the other, and so far along it.
   */
  readonly swells?: (at: number, t: number) => number;
}
/** One point of the skin: which ring it is on, and how far along the tube that is, 0 to 1. */
export interface Stitch {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ring: Ring;
  readonly t: number;
}
export interface Skin {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly index: Uint16Array;
}

/** The normals of a skin wherever its points are now. */
export const smooth = (
  position: ArrayLike<number>,
  index: ArrayLike<number>,
  normal: Float32Array,
): Float32Array => {
  normal.fill(0);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ax, ay, az] = [position[a]!, position[a + 1]!, position[a + 2]!];
    const [ex, ey, ez] = [position[b]! - ax, position[b + 1]! - ay, position[b + 2]! - az];
    const [fx, fy, fz] = [position[c]! - ax, position[c + 1]! - ay, position[c + 2]! - az];
    const [nx, ny, nz] = [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx];
    for (const at of [a, b, c]) {
      normal[at]! += nx;
      normal[at + 1]! += ny;
      normal[at + 2]! += nz;
    }
  }
  for (let i = 0; i < normal.length; i += 3) {
    const l = Math.hypot(normal[i]!, normal[i + 1]!, normal[i + 2]!) || 1;
    normal[i]! /= l;
    normal[i + 1]! /= l;
    normal[i + 2]! /= l;
  }
  return normal;
};

/**
 * Animals are made of these: a body, a neck, legs. `each` hears of every point in turn, to write down what else is known
 * about it. No two tubes with another `seed` have the same lumps.
 */
export const knit = (tubes: readonly Tube[], seed: number, each: (p: Stitch, tube: number) => void): Skin => {
  const position: number[] = [];
  const index: number[] = [];
  for (const [l, { rings, sides, lumps = 0, swells }] of tubes.entries()) {
    const first = position.length / 3;
    for (const [i, ring] of rings.entries()) {
      const [x, y, z, wide, high] = ring;
      const [a, b] = [rings[Math.max(0, i - 1)]!, rings[Math.min(rings.length - 1, i + 1)]!];
      // The ring stands across the way the tube goes. `u` lies as level as it can.
      const w = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const long = Math.hypot(w[0]!, w[1]!, w[2]!);
      const [wx, wy, wz] = [w[0]! / long, w[1]! / long, w[2]! / long];
      const level = Math.abs(wx) > 0.7;
      const flat = level ? Math.hypot(wx, wz) : 1;
      const u = level ? [-wz / flat, 0, wx / flat] : [1, 0, 0];
      const v = [wy * u[2]! - wz * u[1]!, wz * u[0]! - wx * u[2]!, wx * u[1]! - wy * u[0]!];
      const t = i / (rings.length - 1);
      for (let k = 0; k < sides; k++) {
        const at = ((k + (i % 2) * 0.5) / sides) * Math.PI * 2;
        const lump =
          (swells?.(at, t) ?? 1) + (lumps * (hash2(k, i, seed + l) - 0.5) * 2) / Math.max(wide, 0.05);
        const [c, s] = [Math.cos(at) * wide * lump, Math.sin(at) * high * lump];
        const p = {
          x: x + u[0]! * c + v[0]! * s,
          y: y + u[1]! * c + v[1]! * s,
          z: z + u[2]! * c + v[2]! * s,
        };
        position.push(p.x, p.y, p.z);
        each({ ...p, ring, t }, l);
        if (i === rings.length - 1) continue;
        const [p0, q0] = [first + i * sides, first + (i + 1) * sides];
        const n = (k + 1) % sides;
        // The rings are turned by half a side against each other, now this way and now that.
        if (i % 2 === 0) index.push(p0 + k, p0 + n, q0 + k, p0 + n, q0 + n, q0 + k);
        else index.push(p0 + k, q0 + n, q0 + k, p0 + k, p0 + n, q0 + n);
      }
    }
    // A lid on each end.
    for (const [ring, back] of [
      [0, true],
      [rings.length - 1, false],
    ] as const)
      for (let k = 1; k + 1 < sides; k++) {
        const o = first + ring * sides;
        index.push(o, o + (back ? k + 1 : k), o + (back ? k : k + 1));
      }
  }
  return {
    position: new Float32Array(position),
    normal: smooth(position, index, new Float32Array(position.length)),
    index: new Uint16Array(index),
  };
};
