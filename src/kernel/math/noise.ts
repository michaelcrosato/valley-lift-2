/** Repeatable noise built from integer hashes, so every machine makes the same valley. */

/** A well mixed 0..1 value for a pair of integers. */
export const hash2 = (x: number, y: number, seed = 0): number => {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca77);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

const grad2 = (ix: number, iy: number, dx: number, dy: number, seed: number): number => {
  const a = hash2(ix, iy, seed) * Math.PI * 2;
  return Math.cos(a) * dx + Math.sin(a) * dy;
};

/** Smooth 2D gradient noise, about -1..1. */
export const noise2 = (x: number, y: number, seed = 0): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fade(fx);
  const v = fade(fy);
  const a = grad2(ix, iy, fx, fy, seed);
  const b = grad2(ix + 1, iy, fx - 1, fy, seed);
  const c = grad2(ix, iy + 1, fx, fy - 1, seed);
  const d = grad2(ix + 1, iy + 1, fx - 1, fy - 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
};

/** Layers of noise, each finer and fainter. About -1..1. */
export const fbm2 = (
  x: number,
  y: number,
  octaves: number,
  seed = 0,
  gain = 0.5,
  lacunarity = 2.03,
): number => {
  let sum = 0;
  let amp = 1;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y, seed + i * 101) * amp;
    total += amp;
    amp *= gain;
    x = x * lacunarity + 17.13;
    y = y * lacunarity - 9.71;
  }
  return sum / total;
};

/** Smooth 1D noise over time, about -1..1. Used for gusts and small idle motion. */
export const noise1 = (t: number, seed = 0): number => {
  const i = Math.floor(t);
  const f = t - i;
  const a = (hash2(i, 0, seed) * 2 - 1) * f;
  const b = (hash2(i + 1, 0, seed) * 2 - 1) * (f - 1);
  return (a + (b - a) * fade(f)) * 2.2;
};
