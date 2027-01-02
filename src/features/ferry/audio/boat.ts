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
import { grains } from '#audio/stones.ts';
import { blub, bubbles } from '#audio/water.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** What a flat box of boards answers when something knocks on it, by how hard. */
const KNOCKS = [
  { hertz: 97, gain: 0.8, dies: 0.05 },
  { hertz: 173, gain: 0.5, dies: 0.036 },
  { hertz: 296, gain: 0.26, dies: 0.022 },
] as const;

/** Little waves that come in under a flat bottom, and have nowhere to go: a slap, and then it gurgles along the boards. */
export const slaps = (): Samples => {
  const seconds = 7;
  const x = samples(seconds);
  const next = hiss(1801);
  for (let t = 0.05, k = 0; t < seconds; t += 0.34 + 0.8 * Math.abs(next()), k++) {
    const much = 0.25 + 0.75 * Math.abs(next()) ** 1.5;
    const pitch = 1 + 0.16 * next();
    add(
      x,
      ring(
        0.35,
        KNOCKS.map((o) => ({ ...o, hertz: o.hertz * pitch })),
      ),
      much,
      at(t),
      true,
    );
    add(x, burst(0.2, 1802 + k, { from: 80, to: 640, dies: 0.032, rise: 0.012 }), 1.1 * much, at(t), true);
    for (let i = 0; i < 4; i++) {
      const bubble = blub(260 + 420 * Math.abs(next()), 0.014 + 0.02 * Math.abs(next()));
      add(x, bubble, 0.3 * much, at(t + 0.06 + 0.3 * Math.abs(next())), true);
    }
  }
  return level(x, 0.1);
};

/** The river along her strakes as she goes through it, and the froth that she shoves in front of her. */
export const rush = (): Samples => {
  const x = level(bubbles(4.5, 300, 300, 1600, 1821), 0.1);
  add(x, level(filter(whiteNoise(4.5, 1822), 'band', 760, 0.5), 0.07));
  return level(x, 0.15);
};
export const froth = (): Samples => {
  const x = level(filter(filter(whiteNoise(4, 1823), 'low', 3400, 0.5), 'high', 240), 0.1);
  add(x, level(bubbles(4, 220, 500, 2600, 1824), 0.05));
  return level(x, 0.15);
};

/** Wet wood that is pulled over stones. They turn under it, and all of her hums. */
export const grates = (): Samples => {
  const seconds = 3.6;
  const x = level(filter(whiteNoise(seconds, 1831), 'band', 210, 1.1), 0.1);
  add(x, level(filter(whiteNoise(seconds, 1832), 'band', 640, 0.8), 0.04));
  // It sticks and gives, and never in time.
  const next = hiss(1833);
  const gives = samples(seconds).fill(0.3);
  const one = shape(samples(0.35).fill(1), (t) => Math.min(1, t / 0.04) * Math.exp(-t / 0.07));
  for (let k = 0; k < 30; k++) add(gives, one, 0.9, at(seconds * Math.abs(next())), true);
  shape(x, (_, i) => gives[i]!);
  level(x, 0.1);
  return level(
    grains(x, { many: 260, seed: 1834, from: 0, to: seconds, loud: () => 0.5, circle: true }),
    0.12,
  );
};

/** A wooden bucket is pushed under, knocks on a rib, and fills. */
export const scoop = (): Samples => {
  const x = samples(0.7);
  add(x, peak(burst(0.3, 1841, { from: 160, to: 1500, dies: 0.05, rise: 0.02 }), 0.4));
  add(
    x,
    ring(0.2, [
      { hertz: 243, gain: 0.5, dies: 0.028 },
      { hertz: 571, gain: 0.35, dies: 0.016 },
      { hertz: 1130, gain: 0.12, dies: 0.008 },
    ]),
    0.5,
    at(0.07),
  );
  // It takes in less and less air, in a higher and higher voice.
  for (const [k, t] of [0.05, 0.12, 0.18, 0.23, 0.28, 0.32].entries())
    add(x, blub(150 + 46 * k, 0.034 - 0.003 * k), 0.75 * 0.84 ** k, at(t));
  return peak(x, 0.6);
};

/** A bucketful through the air, and flat on to the river after so many seconds. */
export const bucketful = (falls: number): Samples => {
  const x = samples(falls + 1.1);
  add(x, peak(burst(0.45, 1851, { from: 700, to: 3600, dies: 0.09, rise: 0.06 }), 0.16));
  add(x, peak(burst(0.5, 1852, { from: 260, to: 4200, dies: 0.085, rise: 0.008 }), 0.6), 1, at(falls));
  add(x, peak(burst(0.3, 1853, { from: 50, to: 330, dies: 0.045, rise: 0.006 }), 0.5), 1, at(falls));
  const next = hiss(1854);
  for (let k = 0; k < 18; k++) {
    const bubble = blub(300 + 760 * Math.abs(next()), 0.01 + 0.018 * Math.abs(next()));
    add(x, bubble, 0.34 * Math.abs(next()), at(falls + 0.06 + 0.5 * Math.abs(next())));
  }
  return peak(x, 0.7);
};

/** A stone as big as a loaf: it goes in, a hole closes over it, and what it threw up comes down again. */
export const plump = (): Samples => {
  const x = samples(1.5);
  add(x, peak(burst(0.3, 1861, { from: 60, to: 900, dies: 0.03, rise: 0.003 }), 0.6));
  add(x, blub(104, 0.07), 1, at(0.075));
  add(x, peak(burst(0.8, 1862, { from: 420, to: 4600, dies: 0.14, rise: 0.05 }), 0.34), 1, at(0.16));
  const next = hiss(1863);
  for (let k = 0; k < 22; k++) {
    const bubble = blub(240 + 700 * Math.abs(next()), 0.01 + 0.022 * Math.abs(next()));
    add(x, bubble, 0.3 * Math.abs(next()), at(0.2 + 0.7 * Math.abs(next())));
  }
  return peak(x, 0.75);
};

/** A ramp of five boards comes down on stones, hops once, and lies. */
export const ramp = (): Samples => {
  const x = samples(1.1);
  for (const [t, gain] of [
    [0, 1],
    [0.17, 0.36],
    [0.26, 0.15],
  ] as const) {
    add(
      x,
      peak(burst(0.4, 1871 + t * 100, { from: 42, to: 420, dies: 0.04, rise: 0.002 }), 0.8),
      gain,
      at(t),
    );
    add(
      x,
      ring(0.4, [
        { hertz: 118, gain: 0.5, dies: 0.06 },
        { hertz: 207, gain: 0.42, dies: 0.045 },
        { hertz: 389, gain: 0.25, dies: 0.03 },
        { hertz: 704, gain: 0.14, dies: 0.018 },
      ]),
      gain,
      at(t),
    );
  }
  // Two straps of iron with a pin through them.
  for (const t of [0.012, 0.185, 0.27])
    add(
      x,
      ring(0.25, [
        { hertz: 1480, gain: 0.3, dies: 0.03 },
        { hertz: 2620, gain: 0.2, dies: 0.022 },
        { hertz: 4170, gain: 0.1, dies: 0.012 },
      ]),
      0.5 * Math.exp(-t * 5),
      at(t),
    );
  grains(x, { many: 46, seed: 1879, from: 0.01, to: 0.6, loud: (t) => 0.4 * Math.exp(-t / 0.16) });
  return peak(x, 0.8);
};

/** Ten metres of wet hemp fall on a river, from one end to the other. */
export const falls = (): Samples => {
  const x = samples(1.4);
  const next = hiss(1881);
  for (let k = 0; k < 30; k++) {
    const t = 0.02 + 0.026 * k + 0.02 * next();
    add(
      x,
      burst(0.14, 1882 + k, { from: 300, to: 3800, dies: 0.022, rise: 0.003 }),
      0.3 + 0.4 * Math.abs(next()),
      at(Math.max(0, t)),
    );
    add(x, blub(340 + 500 * Math.abs(next()), 0.014), 0.3 * Math.abs(next()), at(Math.max(0, t) + 0.05));
  }
  return peak(x, 0.55);
};
