import { hash2 } from '#kernel/index.ts';

/**
 * The noise that every shader reads: a picture of four kinds of it that repeats without a seam. Kept on this side too,
 * for code that decides where something grows and must see the same drifts.
 */
export const NOISE_SIZE = 256;

/** Gradient noise that repeats, so its picture can be laid edge to edge. */
const tiling = (size: number, period: number, octaves: number, seed: number): Float32Array => {
  const out = new Float32Array(size * size);
  let amp = 1;
  for (let o = 0; o < octaves; o++) {
    const p = period * 2 ** o;
    const gx = new Float32Array(p * p);
    const gy = new Float32Array(p * p);
    for (let i = 0; i < p * p; i++) {
      const a = hash2(i % p, Math.floor(i / p), seed + o) * Math.PI * 2;
      gx[i] = Math.cos(a);
      gy[i] = Math.sin(a);
    }
    for (let y = 0; y < size; y++) {
      const v = ((y + 0.5) / size) * p;
      const j = Math.floor(v);
      const fy = v - j;
      const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const r0 = (j % p) * p;
      const r1 = ((j + 1) % p) * p;
      for (let x = 0; x < size; x++) {
        const u = ((x + 0.5) / size) * p;
        const i = Math.floor(u);
        const fx = u - i;
        const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
        const a = i % p;
        const b = (i + 1) % p;
        const n00 = gx[r0 + a]! * fx + gy[r0 + a]! * fy;
        const n10 = gx[r0 + b]! * (fx - 1) + gy[r0 + b]! * fy;
        const n01 = gx[r1 + a]! * fx + gy[r1 + a]! * (fy - 1);
        const n11 = gx[r1 + b]! * (fx - 1) + gy[r1 + b]! * (fy - 1);
        const top = n00 + (n10 - n00) * sx;
        out[y * size + x]! += (top + (n01 + (n11 - n01) * sx - top) * sy) * amp;
      }
    }
    amp *= 0.5;
  }
  return out;
};

/** Stretches values so that they spread evenly from 0 to 1. */
const spread = (a: Float32Array): Uint8Array => {
  const order = Array.from(a.keys()).sort((i, j) => a[i]! - a[j]!);
  const out = new Uint8Array(a.length);
  order.forEach((i, rank) => (out[i] = Math.round((rank / (a.length - 1)) * 255)));
  return out;
};

let made: Uint8Array<ArrayBuffer> | undefined;

/** Four numbers a point, 0 to 255, from coarse to fine. */
export const noisePicture = (): Uint8Array<ArrayBuffer> => {
  if (made) return made;
  const n = NOISE_SIZE;
  const channels = [tiling(n, 4, 6, 11), tiling(n, 8, 5, 29), tiling(n, 24, 3, 47), tiling(n, 64, 2, 63)].map(
    spread,
  );
  made = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 4; c++) made[i * 4 + c] = channels[c]![i]!;
  return made;
};

/** What `texture(uNoise, vec2(u, v))` gives in a shader that works out corners. Channel 0 is r. */
export const noiseAt = (u: number, v: number, channel: number): number => {
  const picture = noisePicture();
  const n = NOISE_SIZE;
  const x = (u - Math.floor(u)) * n - 0.5;
  const y = (v - Math.floor(v)) * n - 0.5;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const at = (a: number, b: number): number =>
    picture[(((b + n) % n) * n + ((a + n) % n)) * 4 + channel]! / 255;
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * (x - i);
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (x - i);
  return top + (low - top) * (y - j);
};
