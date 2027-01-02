import { hash2 } from '#kernel/index.ts';
import type { Grid } from './grid.ts';

/**
 * Rivers cutting into rising land. Every cell drains to its lowest neighbour. The more land drains through a cell, the
 * harder it cuts. Solved from the outlets upstream, which stays stable at any step size (Braun and Willett, 2013).
 */
export class Drainage {
  readonly n: number;
  readonly cell: number;
  /** The cell each cell drains to. Outlets drain to themselves. */
  readonly to: Int32Array;
  /** Cells sorted so that each comes after the one it drains to. */
  readonly order: Int32Array;
  readonly area: Float32Array;
  readonly #filled: Float32Array;
  readonly #heapKey: Float32Array;
  readonly #heapVal: Int32Array;
  readonly #seen: Uint8Array;

  constructor(n: number, cell: number) {
    this.n = n;
    this.cell = cell;
    const c = n * n;
    this.to = new Int32Array(c);
    this.order = new Int32Array(c);
    this.area = new Float32Array(c);
    this.#filled = new Float32Array(c);
    this.#heapKey = new Float32Array(c + 1);
    this.#heapVal = new Int32Array(c + 1);
    this.#seen = new Uint8Array(c);
  }

  /** Works out where water goes. Hollows are filled to their lip, so every drop reaches an outlet. */
  route(h: Grid, outlet: Uint8Array): void {
    const { n, to, order, area } = this;
    const filled = this.#filled;
    const key = this.#heapKey;
    const val = this.#heapVal;
    const seen = this.#seen;
    seen.fill(0);
    let size = 0;
    const push = (k: number, v: number): void => {
      let i = ++size;
      while (i > 1) {
        const p = i >> 1;
        if (key[p]! <= k) break;
        key[i] = key[p]!;
        val[i] = val[p]!;
        i = p;
      }
      key[i] = k;
      val[i] = v;
    };
    const pop = (): number => {
      const top = val[1]!;
      const k = key[size]!;
      const v = val[size]!;
      size--;
      let i = 1;
      for (;;) {
        let c = i * 2;
        if (c > size) break;
        if (c < size && key[c + 1]! < key[c]!) c++;
        if (key[c]! >= k) break;
        key[i] = key[c]!;
        val[i] = val[c]!;
        i = c;
      }
      key[i] = k;
      val[i] = v;
      return top;
    };
    for (let i = 0; i < outlet.length; i++) {
      if (!outlet[i]) continue;
      seen[i] = 1;
      filled[i] = h[i]!;
      to[i] = i;
      push(h[i]!, i);
    }
    let count = 0;
    while (size > 0) {
      const i = pop();
      order[count++] = i;
      const x = i % n;
      const y = (i / n) | 0;
      const base = filled[i]!;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= n) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if ((dx === 0 && dy === 0) || xx < 0 || xx >= n) continue;
          const j = yy * n + xx;
          if (seen[j]) continue;
          seen[j] = 1;
          to[j] = i;
          filled[j] = Math.max(h[j]!, base + 1e-3);
          push(filled[j], j);
        }
      }
    }
    // On open slopes the steepest way down beats the way the flood arrived.
    for (let k = 0; k < count; k++) {
      const i = order[k]!;
      if (outlet[i]) continue;
      const x = i % n;
      const y = (i / n) | 0;
      let best = (filled[i]! - filled[to[i]!]!) / this.#step(i, to[i]!);
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= n) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if ((dx === 0 && dy === 0) || xx < 0 || xx >= n) continue;
          const j = yy * n + xx;
          const s = (filled[i]! - filled[j]!) / (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
          if (s > best) {
            best = s;
            to[i] = j;
          }
        }
      }
    }
    area.fill(this.cell * this.cell);
    for (let k = count - 1; k >= 0; k--) {
      const i = order[k]!;
      if (to[i] !== i) area[to[i]!]! += area[i]!;
    }
  }

  /** One step of uplift and cutting. `hard` is 0 for soft ground to 1 for rock that resists. */
  cut(h: Grid, uplift: Grid, hard: Grid, k: number, dt: number, outlet: Uint8Array): void {
    const { n, to, order, area, cell } = this;
    for (let q = 0; q < n * n; q++) {
      const i = order[q]!;
      if (outlet[i]) continue;
      const r = to[i]!;
      const f = (k * (1 - 0.75 * hard[i]!) * dt * Math.sqrt(area[i]!)) / (cell * this.#step(i, r));
      const up = h[i]! + uplift[i]! * dt;
      // Below its outlet means a filled hollow: leave it, so lakes silt up instead of digging down.
      h[i] = h[r]! < up ? (up + f * h[r]!) / (1 + f) : up;
    }
  }

  #step(i: number, j: number): number {
    const d = Math.abs(i - j);
    return d === 1 || d === this.n ? 1 : Math.SQRT2;
  }
}

/** Loose ground slides until it is no steeper than it can stand. Rock stands steeper. */
export const slump = (
  h: Grid,
  n: number,
  cell: number,
  hard: Grid,
  passes: number,
  soil = 0.62,
  rock = 1.5,
): void => {
  for (let p = 0; p < passes; p++) {
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const i = y * n + x;
        const max = (soil + (rock - soil) * hard[i]!) * cell;
        for (const [j, d] of [
          [i + 1, 1],
          [i + n, 1],
          [i + n + 1, Math.SQRT2],
          [i + n - 1, Math.SQRT2],
        ] as const) {
          const diff = h[i]! - h[j]!;
          const over = Math.abs(diff) - max * d;
          if (over > 0) {
            const move = Math.sign(diff) * over * 0.22;
            h[i]! -= move;
            h[j]! += move;
          }
        }
      }
    }
  }
};

/**
 * Rain, one drop at a time. Drops pick up soil where they speed up and leave it where they slow down. This is what
 * puts small gullies on the slopes and fans of gravel at their feet.
 */
export const rain = (
  h: Grid,
  n: number,
  cell: number,
  hard: Grid,
  o: { drops: number; seed: number; strength: number; settled?: Grid },
): void => {
  const R = 2;
  const kernel: { dx: number; dy: number; w: number }[] = [];
  let total = 0;
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const w = Math.max(0, R + 0.5 - Math.hypot(dx, dy));
      if (w > 0) kernel.push({ dx, dy, w });
      total += w;
    }
  for (const k of kernel) k.w /= total;

  for (let d = 0; d < o.drops; d++) {
    let x = R + 1 + hash2(d, 1, o.seed) * (n - 2 * R - 3);
    let y = R + 1 + hash2(d, 2, o.seed) * (n - 2 * R - 3);
    let vx = 0;
    let vy = 0;
    let speed = 1;
    let water = 1;
    let load = 0;
    for (let life = 0; life < 72; life++) {
      const ix = x | 0;
      const iy = y | 0;
      const fx = x - ix;
      const fy = y - iy;
      const i = iy * n + ix;
      const a = h[i]!;
      const b = h[i + 1]!;
      const c = h[i + n]!;
      const e = h[i + n + 1]!;
      const gx = ((b - a) * (1 - fy) + (e - c) * fy) / cell;
      const gy = ((c - a) * (1 - fx) + (e - b) * fx) / cell;
      const here = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + e * fx * fy;
      vx = vx * 0.3 - gx * 0.7;
      vy = vy * 0.3 - gy * 0.7;
      const l = Math.hypot(vx, vy);
      if (l < 1e-5) break;
      vx /= l;
      vy /= l;
      x += vx;
      y += vy;
      if (x < R + 1 || y < R + 1 || x >= n - R - 2 || y >= n - R - 2) break;
      const jx = x | 0;
      const jy = y | 0;
      const ux = x - jx;
      const uy = y - jy;
      const j = jy * n + jx;
      const next =
        h[j]! * (1 - ux) * (1 - uy) +
        h[j + 1]! * ux * (1 - uy) +
        h[j + n]! * (1 - ux) * uy +
        h[j + n + 1]! * ux * uy;
      const drop = next - here;
      const can = Math.max(-drop / cell, 0.012) * speed * water * 5 * o.strength;
      if (drop > 0 || load > can) {
        const put = drop > 0 ? Math.min(drop, load) : (load - can) * 0.3;
        load -= put;
        h[i]! += put * (1 - fx) * (1 - fy);
        h[i + 1]! += put * fx * (1 - fy);
        h[i + n]! += put * (1 - fx) * fy;
        h[i + n + 1]! += put * fx * fy;
        if (o.settled) o.settled[i]! += put;
      } else {
        const take = Math.min((can - load) * 0.32 * (1 - 0.8 * hard[i]!), -drop);
        for (const k of kernel) h[i + k.dy * n + k.dx]! -= take * k.w;
        load += take;
      }
      speed = Math.sqrt(Math.max(0, speed * speed - (drop / cell) * 3.2));
      water *= 0.985;
    }
  }
};
