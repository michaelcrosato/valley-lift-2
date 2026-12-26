/** Smooth lines through hand-placed points: the river and the roads. */

export interface PathSample {
  readonly x: number;
  readonly z: number;
  /** Position along the hand-placed points: 3.5 is halfway between the fourth and the fifth. */
  readonly t: number;
  /** Metres from the start. */
  readonly s: number;
}

const catmull = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Points along the line about `step` metres apart. */
export const samplePath = (points: readonly { x: number; z: number }[], step: number): PathSample[] => {
  const out: PathSample[] = [];
  const p = (i: number): { x: number; z: number } => points[Math.min(points.length - 1, Math.max(0, i))]!;
  let s = 0;
  const add = (x: number, z: number, t: number): void => {
    const last = out[out.length - 1];
    if (last) s += Math.hypot(x - last.x, z - last.z);
    out.push({ x, z, t, s });
  };
  for (let i = 0; i < points.length - 1; i++) {
    const n = Math.max(2, Math.ceil(Math.hypot(p(i + 1).x - p(i).x, p(i + 1).z - p(i).z) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      add(
        catmull(p(i - 1).x, p(i).x, p(i + 1).x, p(i + 2).x, t),
        catmull(p(i - 1).z, p(i).z, p(i + 1).z, p(i + 2).z, t),
        i + t,
      );
    }
  }
  const end = points[points.length - 1]!;
  add(end.x, end.z, points.length - 1);
  return out;
};

/**
 * How high the bridge is that carries a road at `t`, if one does. Two points in a row that say how high they are have a
 * bridge between them.
 */
export const deckAt = (points: readonly (readonly number[])[], t: number): number | undefined => {
  const i = Math.min(points.length - 2, Math.floor(t));
  const a = points[i]?.[2];
  const b = points[i + 1]?.[2];
  return a === undefined || b === undefined ? undefined : a + (b - a) * (t - i);
};

/** Reads a value set at each hand-placed point, eased between them. */
export const alongPath = (values: readonly number[], t: number): number => {
  const i = Math.min(values.length - 2, Math.max(0, Math.floor(t)));
  const f = Math.min(1, Math.max(0, t - i));
  const s = f * f * (3 - 2 * f);
  return values[i]! * (1 - s) + values[i + 1]! * s;
};
