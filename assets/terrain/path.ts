/** Distance from every cell of a grid to a path. */
import type { PathSample } from '#world/path.ts';

/** For every cell of a grid: the distance to the nearest sample, and which sample that is. */
export const nearestOnPath = (
  samples: readonly PathSample[],
  n: number,
  cell: number,
): { distance: Float32Array; index: Int32Array } => {
  const half = (n * cell) / 2;
  const index = new Int32Array(n * n).fill(-1);
  const distance = new Float32Array(n * n).fill(1e9);
  const px = (i: number): number => ((i % n) + 0.5) * cell - half;
  const pz = (i: number): number => (((i / n) | 0) + 0.5) * cell - half;
  const offer = (i: number, s: number): void => {
    if (s < 0) return;
    const p = samples[s]!;
    const d = Math.hypot(px(i) - p.x, pz(i) - p.z);
    if (d < distance[i]!) {
      distance[i] = d;
      index[i] = s;
    }
  };
  samples.forEach((p, s) => {
    const x = Math.floor((p.x + half) / cell);
    const y = Math.floor((p.z + half) / cell);
    if (x >= 0 && y >= 0 && x < n && y < n) offer(y * n + x, s);
  });
  // Pass each cell's best guess to its neighbours, forward then back. Twice is enough for these gentle curves.
  for (let round = 0; round < 2; round++) {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (x > 0) offer(i, index[i - 1]!);
        if (y > 0) offer(i, index[i - n]!);
        if (x > 0 && y > 0) offer(i, index[i - n - 1]!);
        if (x < n - 1 && y > 0) offer(i, index[i - n + 1]!);
      }
    for (let y = n - 1; y >= 0; y--)
      for (let x = n - 1; x >= 0; x--) {
        const i = y * n + x;
        if (x < n - 1) offer(i, index[i + 1]!);
        if (y < n - 1) offer(i, index[i + n]!);
        if (x < n - 1 && y < n - 1) offer(i, index[i + n + 1]!);
        if (x > 0 && y < n - 1) offer(i, index[i + n - 1]!);
      }
  }
  return { distance, index };
};
