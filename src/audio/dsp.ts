/**
 * Sound made from arithmetic: numbers in, numbers out. Nothing here needs a browser, so tests can look at the result.
 * Loops are made as if time were a circle, so their end meets their beginning without a click.
 */

/** Samples a second in everything made here. The browser converts it to what the machine plays. */
export const RATE = 48000;

export type Samples = Float32Array<ArrayBuffer>;

export const samples = (seconds: number): Samples => new Float32Array(Math.round(seconds * RATE));

/** Random numbers from -1 to 1. Quick, and the same for the same seed. */
export const hiss = (seed: number): (() => number) => {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2147483648 - 1;
  };
};

export const whiteNoise = (seconds: number, seed: number): Samples => {
  const next = hiss(seed);
  return samples(seconds).map(next);
};

export type FilterKind = 'low' | 'high' | 'band';

/**
 * A second-order filter, applied in place. `circle` runs it round twice and keeps the second round, which is what a
 * loop that never ends would sound like.
 */
export const filter = (x: Samples, kind: FilterKind, hertz: number, q = 0.707, circle = true): Samples => {
  const w = (2 * Math.PI * Math.min(hertz, RATE * 0.47)) / RATE;
  const c = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = (kind === 'low' ? (1 - c) / 2 : kind === 'high' ? (1 + c) / 2 : alpha) / a0;
  const b1 = (kind === 'low' ? 1 - c : kind === 'high' ? -(1 + c) : 0) / a0;
  const b2 = kind === 'band' ? -b0 : b0;
  const a1 = (-2 * c) / a0;
  const a2 = (1 - alpha) / a0;
  let s1 = 0;
  let s2 = 0;
  if (circle)
    for (const v of x) {
      const y = b0 * v + s1;
      s1 = b1 * v - a1 * y + s2;
      s2 = b2 * v - a2 * y;
    }
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!;
    const y = b0 * v + s1;
    s1 = b1 * v - a1 * y + s2;
    s2 = b2 * v - a2 * y;
    x[i] = y;
  }
  return x;
};

/** The same band filter, but its pitch moves: `hertz` is asked at every 16th sample. */
export const sweep = (x: Samples, hertz: (i: number) => number, q: number, circle = true): Samples => {
  let low = 0;
  let band = 0;
  const damp = 1 / q;
  const once = (keep: boolean): void => {
    let f = 0;
    for (let i = 0; i < x.length; i++) {
      if ((i & 15) === 0) f = Math.tan((Math.PI * Math.min(hertz(i), RATE * 0.4)) / RATE);
      const v = x[i]!;
      // A state variable filter that stays steady however fast it is moved.
      const g = 1 / (1 + f * (f + damp));
      const high = g * (v - low - (f + damp) * band);
      const b1 = f * high + band;
      const l1 = f * b1 + low;
      band = f * high + b1;
      low = f * b1 + l1;
      if (keep) x[i] = b1 * damp;
    }
  };
  if (circle) once(false);
  once(true);
  return x;
};

/** Multiplies every sample by something that depends on when it is. */
export const shape = (x: Samples, by: (seconds: number, i: number) => number): Samples => {
  for (let i = 0; i < x.length; i++) x[i]! *= by(i / RATE, i);
  return x;
};

/** Adds `b` times `gain` onto `a`, from sample `at` on, wrapping round the end when `circle`. */
export const mix = (a: Samples, b: Samples, gain = 1, at = 0, circle = false): Samples => {
  const n = a.length;
  for (let i = 0; i < b.length; i++) {
    const j = at + i;
    if (j < n && j >= 0) a[j]! += b[i]! * gain;
    else if (circle) a[((j % n) + n) % n]! += b[i]! * gain;
  }
  return a;
};

export const loudest = (x: Samples): number => {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  return m;
};

/** Average power, as an amplitude. */
export const strength = (x: Samples): number => {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / x.length);
};

/** Scales so that its strength is `level`, but never past full scale. Several channels keep their balance. */
export const level = <T extends Samples | readonly Samples[]>(x: T, to: number): T => {
  const all: readonly Samples[] = x instanceof Float32Array ? [x] : x;
  const power = Math.sqrt(all.reduce((a, c) => a + strength(c) ** 2, 0) / all.length);
  const peak = Math.max(...all.map(loudest));
  const k = Math.min(to / Math.max(power, 1e-9), 0.98 / Math.max(peak, 1e-9));
  for (const c of all) for (let i = 0; i < c.length; i++) c[i]! *= k;
  return x;
};

/** Scales so that its highest point is `to`. For single sounds. */
export const peak = (x: Samples, to: number): Samples => {
  const k = to / Math.max(loudest(x), 1e-9);
  for (let i = 0; i < x.length; i++) x[i]! *= k;
  return x;
};

/** Rounds off peaks, as a tired loudspeaker does. */
export const drive = (x: Samples, much: number): Samples => {
  const k = 1 / Math.tanh(much);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i]! * much) * k;
  return x;
};

/** A struck thing: tones that each die away in their own time. */
export const ring = (
  seconds: number,
  tones: readonly { readonly hertz: number; readonly gain: number; readonly dies: number }[],
): Samples => {
  const x = samples(seconds);
  for (const t of tones) {
    const w = (2 * Math.PI * t.hertz) / RATE;
    const k = Math.exp(-1 / (t.dies * RATE));
    let a = t.gain;
    for (let i = 0; i < x.length; i++) {
      x[i]! += a * Math.sin(w * i);
      a *= k;
    }
  }
  // Take the corner off the start.
  for (let i = 0; i < 48 && i < x.length; i++) x[i]! *= i / 48;
  return x;
};

/** A burst of noise that starts at once and dies away. */
export const burst = (
  seconds: number,
  seed: number,
  o: { readonly from?: number; readonly to?: number; readonly dies: number; readonly rise?: number },
): Samples => {
  const x = whiteNoise(seconds, seed);
  if (o.from !== undefined) filter(x, 'high', o.from, 0.707, false);
  if (o.to !== undefined) filter(x, 'low', o.to, 0.707, false);
  const rise = o.rise ?? 0.002;
  return shape(x, (t) => Math.min(1, t / rise) * Math.exp(-Math.max(0, t - rise) / o.dies));
};
