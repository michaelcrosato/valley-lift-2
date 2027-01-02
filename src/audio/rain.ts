import {
  burst,
  filter,
  hiss,
  level,
  mix as add,
  RATE,
  ring,
  samples,
  whiteNoise,
  type Samples,
} from './dsp.ts';

/**
 * Rain by what it falls on. Each is a loop of drops, every one with a strength of its own: most are small and run
 * together, and a few are heard by themselves.
 */

/** Scatters drops round a loop, so many a second. The higher `rare`, the fewer stand out from the rest. */
const patter = (
  x: Samples,
  drops: readonly Samples[],
  many: number,
  seed: number,
  rare: number,
  gain = 1,
): Samples => {
  const next = hiss(seed);
  const count = Math.round((many * x.length) / RATE);
  for (let k = 0; k < count; k++) {
    const drop = drops[k % drops.length]!;
    const at = Math.floor((0.5 + 0.5 * next()) * (x.length - 1));
    add(x, drop, gain * (0.05 + Math.abs(next()) ** rare) * (next() < 0 ? -1 : 1), at, true);
  }
  return x;
};

/** Grass and earth, all round: a soft rush without any drop in it that one could point at. */
export const rainAllRound = (seed: number): Samples => {
  const x = filter(filter(whiteNoise(6, seed), 'high', 620, 0.5), 'low', 5200, 0.5);
  level(x, 0.1);
  return add(x, level(filter(whiteNoise(6, seed + 1), 'band', 310, 0.4), 0.02));
};

/** The drops close by, on leaves and in puddles. */
export const rainCloseBy = (seed: number): Samples => {
  const leaf = [0, 1, 2].map((k) =>
    burst(0.012, seed + k, { from: 1300 + 500 * k, to: 6800, dies: 0.0018 + 0.0005 * k, rise: 0.0003 }),
  );
  const earth = [3, 4].map((k) =>
    burst(0.03, seed + k, { from: 170, to: 1500 + 400 * k, dies: 0.0045, rise: 0.0006 }),
  );
  const x = patter(samples(6), leaf, 210, seed + 5, 5);
  return level(patter(x, earth, 70, seed + 6, 4, 1.6), 0.1);
};

/** Thin steel and thick glass. It rings a little and drums a little. */
export const rainOnSteel = (seed: number): Samples => {
  const next = hiss(seed);
  const pings = [0, 1, 2, 3, 4].map((k) => {
    const hertz = 420 * 1.62 ** k;
    const x = ring(0.05, [
      { hertz, gain: 0.7, dies: 0.009 },
      { hertz: hertz * (1.7 + 0.2 * next()), gain: 0.45, dies: 0.006 },
      { hertz: hertz * (2.9 + 0.3 * next()), gain: 0.25, dies: 0.003 },
    ]);
    return add(x, burst(0.02, seed + 1 + k, { from: 900, to: 9000, dies: 0.0012, rise: 0.0002 }), 0.5);
  });
  const drums = burst(0.09, seed + 7, { from: 70, to: 380, dies: 0.018, rise: 0.001 });
  const x = patter(samples(5), pings, 130, seed + 8, 4);
  return level(patter(x, [drums], 34, seed + 9, 3, 2.2), 0.12);
};

/** Canvas on ropes, from beside it: every drop is a dull knock with a crack on top. */
export const rainOnCanvas = (seed: number): Samples => {
  const knocks = [0, 1, 2, 3].map((k) => {
    const x = ring(0.07, [
      { hertz: 118 + 34 * k, gain: 0.6, dies: 0.013 },
      { hertz: 262 + 61 * k, gain: 0.34, dies: 0.007 },
    ]);
    add(x, burst(0.05, seed + k, { from: 140, to: 1300, dies: 0.0048, rise: 0.0005 }), 0.9);
    return add(x, burst(0.012, seed + 4 + k, { from: 1800, to: 7000, dies: 0.0011, rise: 0.0002 }), 0.34);
  });
  return level(patter(samples(5), knocks, 150, seed + 9, 4), 0.13);
};

/** One drop from an edge into the puddle it has made: a tick, and then the note of the bubble it leaves. */
export const drip = (seed: number, hertz: number): Samples => {
  const x = burst(0.16, seed, { from: 1600, to: 7500, dies: 0.0014, rise: 0.0002 });
  let phase = 0;
  const from = Math.round(0.011 * RATE);
  for (let i = from; i < x.length; i++) {
    const t = (i - from) / RATE;
    phase += (2 * Math.PI * hertz * (1 + 2.4 * t)) / RATE;
    x[i]! += 0.8 * Math.min(1, t / 0.0016) * Math.exp(-t / 0.021) * Math.sin(phase);
  }
  return level(x, 0.07);
};

/** What a roof of slates gathers runs over its edge in strings, and splashes on the stones along the wall. */
export const offTheRoof = (seed: number): Samples => {
  const next = hiss(seed);
  const falls = [0, 1, 2, 3, 4].map((k) => {
    const x = drip(seed + k, 700 + 260 * k + 60 * next());
    return add(x, burst(0.05, seed + 5 + k, { from: 700, to: 6000, dies: 0.006, rise: 0.0006 }), 0.32);
  });
  const x = patter(samples(6), falls, 46, seed + 11, 2.2);
  level(x, 0.1);
  // The strings close to one another that nobody can tell apart.
  return level(add(x, level(filter(whiteNoise(6, seed + 12), 'band', 2100, 0.5), 0.022)), 0.1);
};

/** Drops in a fire: each hisses for a moment. */
export const rainOnFire = (seed: number): Samples => {
  const next = hiss(seed);
  const x = samples(4);
  for (let k = 0; k < 30; k++)
    add(
      x,
      burst(0.32, seed + 1 + (k % 5), {
        from: 2600,
        to: 9500,
        dies: 0.03 + 0.05 * Math.abs(next()),
        rise: 0.006,
      }),
      0.1 + Math.abs(next()) ** 3,
      Math.floor((0.5 + 0.5 * next()) * (x.length - 1)),
      true,
    );
  return level(x, 0.06);
};
