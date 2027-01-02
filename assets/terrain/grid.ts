/** Square grids of numbers, and the few operations the terrain generator needs. */

export type Grid = Float32Array<ArrayBuffer>;

export const makeGrid = (n: number): Grid => new Float32Array(n * n);

const cubic = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Doubles the resolution with a smooth curve. Samples sit at cell centres in both grids. */
export const upsample2 = (src: Grid, n: number): Grid => {
  const m = n * 2;
  const out = makeGrid(m);
  const at = (x: number, y: number): number =>
    src[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))]!;
  for (let y = 0; y < m; y++) {
    const fy = (y + 0.5) / 2 - 0.5;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    for (let x = 0; x < m; x++) {
      const fx = (x + 0.5) / 2 - 0.5;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const row = (dy: number): number =>
        cubic(at(ix - 1, iy + dy), at(ix, iy + dy), at(ix + 1, iy + dy), at(ix + 2, iy + dy), tx);
      out[y * m + x] = cubic(row(-1), row(0), row(1), row(2), ty);
    }
  }
  return out;
};

/** Averages 2x2 blocks. */
export const downsample2 = (src: Grid, n: number): Grid => {
  const m = n / 2;
  const out = makeGrid(m);
  for (let y = 0; y < m; y++)
    for (let x = 0; x < m; x++) {
      const i = y * 2 * n + x * 2;
      out[y * m + x] = (src[i]! + src[i + 1]! + src[i + n]! + src[i + n + 1]!) / 4;
    }
  return out;
};

/** A soft blur, run as three box blurs in each direction. */
export const blur = (src: Grid, n: number, radius: number): Grid => {
  let a = src.slice();
  let b = makeGrid(n);
  const r = Math.max(1, Math.round(radius));
  const w = 1 / (2 * r + 1);
  const pass = (from: Grid, to: Grid, step: number, line: number): void => {
    for (let l = 0; l < n; l++) {
      const o = l * line;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += from[o + Math.min(n - 1, Math.max(0, k)) * step]!;
      for (let i = 0; i < n; i++) {
        to[o + i * step] = sum * w;
        sum += from[o + Math.min(n - 1, i + r + 1) * step]! - from[o + Math.max(0, i - r) * step]!;
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    pass(a, b, 1, n);
    [a, b] = [b, a];
    pass(a, b, n, 1);
    [a, b] = [b, a];
  }
  return a;
};

const widen = (src: Grid, n: number, square: boolean, pick: (a: number, b: number) => number): Grid => {
  const out = makeGrid(n);
  for (let y = 0; y < n; y++) {
    const up = Math.max(0, y - 1) * n;
    const down = Math.min(n - 1, y + 1) * n;
    for (let x = 0; x < n; x++) {
      const l = Math.max(0, x - 1);
      const r = Math.min(n - 1, x + 1);
      let v = pick(
        pick(src[y * n + x]!, src[y * n + l]!),
        pick(src[y * n + r]!, pick(src[up + x]!, src[down + x]!)),
      );
      if (square) v = pick(v, pick(pick(src[up + l]!, src[up + r]!), pick(src[down + l]!, src[down + r]!)));
      out[y * n + x] = v;
    }
  }
  return out;
};

/** Fills trenches narrower than about twice `radius` cells and leaves everything else alone. */
export const fillTrenches = (src: Grid, n: number, radius: number): Grid => {
  let g = src;
  for (let k = 0; k < radius; k++) g = widen(g, n, k % 2 === 1, Math.max);
  for (let k = 0; k < radius; k++) g = widen(g, n, k % 2 === 1, Math.min);
  return g;
};
