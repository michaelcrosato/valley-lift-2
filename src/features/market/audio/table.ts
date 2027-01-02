/** What is heard at a table, when something is put on it, sold from it, or blown off it. */
import {
  burst,
  filter,
  hiss,
  level,
  mix as add,
  peak,
  RATE,
  ring,
  samples,
  shape,
  whiteNoise,
  type Samples,
} from '#audio/dsp.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);
/** Lets the end of it run out, so that nothing breaks off. */
const fades = (x: Samples, seconds = 0.05): Samples => {
  const n = at(seconds);
  for (let i = 0; i < n; i++) x[x.length - 1 - i]! *= i / n;
  return x;
};
/** The same thing some times over, each time as hard and as high as it happens to come. */
const falls = (
  seconds: number,
  when: readonly number[],
  seed: number,
  one: (high: number, k: number) => Samples,
): Samples => {
  const next = hiss(seed);
  const x = samples(seconds);
  for (const [k, t] of when.entries())
    add(x, one(1 + 0.13 * next(), k), 0.45 + 0.55 * Math.abs(next()), at(t));
  return fades(x);
};

/** A full tin: it is the lid that rings, and the fruit in it that stops it. */
const tin = (high: number, dies = 1): Samples =>
  add(
    ring(0.16, [
      { hertz: 590 * high, gain: 0.6, dies: 0.017 * dies },
      { hertz: 1460 * high, gain: 0.5, dies: 0.014 * dies },
      { hertz: 2630 * high, gain: 0.32, dies: 0.01 * dies },
      { hertz: 4750 * high, gain: 0.13, dies: 0.006 * dies },
    ]),
    burst(0.05, 1301, { from: 180, to: 3600, dies: 0.004 }),
    0.5,
  );
/** Dry birch, as thin as a finger. */
const spoon = (high: number): Samples =>
  add(
    ring(0.1, [
      { hertz: 1180 * high, gain: 0.7, dies: 0.009 },
      { hertz: 2050 * high, gain: 0.45, dies: 0.006 },
      { hertz: 3620 * high, gain: 0.2, dies: 0.0035 },
    ]),
    burst(0.03, 1302, { from: 900, to: 6000, dies: 0.0022 }),
    0.35,
  );
/** Something soft and heavy on boards. `heavy` is how much of it is heard, and how much of what it lies on. */
const thud = (heavy: number, seed: number): Samples =>
  add(
    ring(0.3, [
      { hertz: 108, gain: 0.7 * heavy, dies: 0.045 },
      { hertz: 197, gain: 0.55, dies: 0.032 },
      { hertz: 362, gain: 0.34 * heavy, dies: 0.019 },
      { hertz: 690, gain: 0.16 * heavy, dies: 0.01 },
    ]),
    burst(0.2, seed, { from: 120, to: 2400 * heavy, dies: 0.014 }),
    0.7,
  );
/** Folded cloth that is put down: hardly a thud, and then the air that goes out of it. */
const lays = (seed: number): Samples =>
  add(
    shape(filter(whiteNoise(0.34, seed), 'band', 1500, 0.6, false), (t) =>
      t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) / 0.06),
    ),
    thud(0.5, seed + 1),
    0.55,
  );

export const table = {
  tins: () => {
    // Four, three, two, one. Somebody has done this before.
    const when = [0, 0.16, 0.3, 0.47, 0.78, 0.94, 1.1, 1.42, 1.6, 1.98];
    return peak(
      falls(2.3, when, 1310, (high) => tin(high)),
      0.6,
    );
  },
  spoons: () => {
    const when = [0, 0.05, 0.11, 0.13, 0.21, 0.4, 0.45, 0.52, 0.83, 0.95, 1.02, 1.05];
    return peak(falls(1.3, when, 1311, spoon), 0.5);
  },
  folds: () =>
    peak(
      falls(1.9, [0, 0.72, 1.4], 1312, (_, k) => lays(1313 + 3 * k)),
      0.45,
    ),
  wheels: () =>
    peak(
      falls(2, [0, 0.85, 1.5], 1320, (_, k) => thud(1, 1321 + k)),
      0.7,
    ),

  /** Three coins into a cash box that used to hold something else. */
  coins: () => {
    const x = samples(0.9);
    for (const [t, high, gain] of [
      [0, 1, 1],
      [0.13, 1.17, 0.7],
      [0.31, 0.92, 0.85],
    ] as const) {
      const coin = ring(0.4, [
        { hertz: 4210 * high, gain: 0.5, dies: 0.05 },
        { hertz: 6130 * high, gain: 0.42, dies: 0.04 },
        { hertz: 8900 * high, gain: 0.25, dies: 0.022 },
        { hertz: 810, gain: 0.45, dies: 0.02 },
        { hertz: 1390, gain: 0.3, dies: 0.016 },
      ]);
      add(x, coin, gain, at(t));
      // It falls over once more before it lies.
      add(x, coin, 0.34 * gain, at(t + 0.07));
      add(x, coin, 0.16 * gain, at(t + 0.105));
    }
    return peak(fades(x), 0.42);
  },

  /** Thirty tins over an edge. */
  tumbles: () => {
    const next = hiss(1330);
    const when = Array.from({ length: 34 }, () => 0.05 + 1.5 * Math.abs(next()) ** 1.6).sort((a, b) => a - b);
    const x = falls(2.3, when, 1331, (high) => tin(high, 1.5));
    // And the ones that reach the ground.
    for (let k = 0; k < 12; k++)
      add(
        x,
        burst(0.12, 1340 + k, { from: 70, to: 700, dies: 0.014 }),
        0.5,
        at(0.45 + 1.2 * Math.abs(next())),
      );
    return peak(fades(x), 0.85);
  },
  clatters: () => {
    const next = hiss(1350);
    const when = Array.from({ length: 30 }, () => 1.1 * Math.abs(next()) ** 1.4).sort((a, b) => a - b);
    return peak(falls(1.3, when, 1351, spoon), 0.7);
  },
  drops: () =>
    peak(
      falls(1.7, [0.1, 0.32, 0.39, 1.1], 1360, (_, k) => thud(1, 1361 + k)),
      0.85,
    ),
  /** Three metres of cloth find out that they are a sail. */
  sails: () => {
    const x = samples(1.5);
    for (const [k, t] of [0, 0.21, 0.35, 0.62, 0.74, 1.08].entries()) {
      add(x, burst(0.2, 1370 + k, { from: 80, to: 1100, dies: 0.024, rise: 0.006 }), 1 - 0.12 * k, at(t));
      add(x, burst(0.1, 1380 + k, { from: 1200, to: 6000, dies: 0.011, rise: 0.003 }), 0.35, at(t));
    }
    return peak(fades(x), 0.7);
  },
};

/** Two dozen flags no longer than a hand. They do not slap, they rattle. */
export const rattles = (): Samples => {
  const seconds = 4;
  const next = hiss(1390);
  const x = samples(seconds);
  const snaps = [0, 1, 2, 3, 4].map((k) =>
    add(
      burst(0.05, 1391 + k, { from: 700 + 260 * k, to: 5200, dies: 0.006, rise: 0.0012 }),
      ring(0.05, [{ hertz: 310 + 47 * k, gain: 0.5, dies: 0.008 }]),
      0.5,
    ),
  );
  for (let k = 0; k < 430; k++)
    add(
      x,
      snaps[Math.floor((0.5 + 0.5 * next()) * 4.999)]!,
      0.2 + 0.6 * Math.abs(next()) ** 2,
      Math.floor(Math.abs(next()) * x.length),
      true,
    );
  return level(add(x, filter(whiteNoise(seconds, 1399), 'band', 2400, 0.6), 0.03), 0.06);
};

/** A box of wood that is pushed in over a floor of metal, and how it comes against the seat. */
export const shoves = (): Samples => {
  const x = samples(1.15);
  const scrape = shape(filter(whiteNoise(0.7, 1400), 'band', 780, 1.1, false), (t) => {
    const k = t / 0.7;
    return Math.sin(Math.PI * k) ** 0.6 * (0.7 + 0.3 * Math.sin(190 * t + 3 * Math.sin(31 * t)));
  });
  add(x, peak(scrape, 0.34));
  add(
    x,
    peak(
      shape(filter(whiteNoise(0.7, 1401), 'low', 190, 1, false), (t) => Math.sin((Math.PI * t) / 0.7)),
      0.3,
    ),
  );
  add(x, thud(1, 1402), 0.75, at(0.68));
  // What is in it arrives a little later.
  for (const [k, t] of [0.7, 0.73, 0.79].entries()) add(x, spoon(0.9 + 0.1 * k), 0.16, at(t));
  return peak(fades(x), 0.65);
};
/** A strip of sticking plaster comes off its roll, and a thumb goes over it twice. */
export const tears = (): Samples => {
  const next = hiss(1410);
  const x = samples(1.5);
  for (let t = 0; t < 0.42; t += 0.0026 + 0.0018 * Math.abs(next()))
    add(
      x,
      burst(0.008, 1411 + at(t), { from: 1500, to: 9000, dies: 0.0011, rise: 0.0002 }),
      (0.35 + 0.65 * Math.abs(next())) * Math.sin((Math.PI * (t + 0.03)) / 0.48),
      at(t),
    );
  for (const t of [0.78, 1.12])
    add(
      x,
      shape(
        filter(whiteNoise(0.24, 1500 + at(t)), 'band', 2100, 0.8, false),
        (s) => Math.sin((Math.PI * s) / 0.24) ** 2,
      ),
      0.24,
      at(t),
    );
  return peak(fades(x), 0.4);
};
