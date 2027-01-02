import { TAU } from '#kernel/index.ts';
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

/** Air that has been folded into something thick and comes out of it again. It gets higher as the bubble closes. */
const blub = (hertz: number, dies: number): Samples => {
  const x = samples(dies * 7);
  let turn = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    turn += (hertz * (1 + (1.1 * t) / dies / 7)) / RATE;
    x[i] = Math.sin(TAU * turn) * Math.exp(-t / dies) * Math.min(1, t / 0.004);
  }
  return x;
};

/** Soup that goes to and fro in a pot. Round and round, without a seam. */
export const slosh = (): Samples => {
  const seconds = 3.2;
  const next = hiss(1168);
  const x = samples(seconds);
  for (let k = 0; k < 34; k++) {
    const hertz = 190 + 420 * Math.abs(next()) ** 1.6;
    const bubble = blub(hertz, 0.018 + 0.03 * Math.abs(next()));
    add(x, bubble, 0.25 + 0.75 * Math.abs(next()), Math.floor(Math.abs(next()) * x.length), true);
  }
  level(x, 0.1);
  // What runs along the side of it: four waves, not all alike.
  const wash = filter(filter(whiteNoise(seconds, 1169), 'band', 950, 0.7), 'low', 2600, 0.7);
  shape(wash, (t) => (0.55 + 0.45 * Math.sin((TAU * t) / 1.6)) * Math.sin((TAU * 2.5 * t) / 2) ** 2);
  return level(add(x, level(wash, 0.05)), 0.1);
};

/** Enamel on enamel: a lid that has never fitted hops up and settles again, faster and faster. */
export const lid = (): Samples => {
  const x = samples(0.62);
  const tap = add(
    ring(0.32, [
      { hertz: 1180, gain: 0.5, dies: 0.035 },
      { hertz: 2310, gain: 0.8, dies: 0.052 },
      { hertz: 3670, gain: 0.55, dies: 0.04 },
      { hertz: 5240, gain: 0.35, dies: 0.024 },
      { hertz: 7430, gain: 0.16, dies: 0.013 },
    ]),
    burst(0.02, 1170, { from: 900, to: 7000, dies: 0.002 }),
    0.5,
  );
  for (const [t, gain] of [
    [0, 1],
    [0.088, 0.66],
    [0.152, 0.45],
    [0.198, 0.32],
    [0.231, 0.22],
    [0.256, 0.15],
  ] as const)
    add(x, tap, gain, at(t));
  return peak(x, 0.7);
};

/** A spoon goes into it, knocks on the enamel on its way out, and drips. */
export const dip = (): Samples => {
  const x = samples(0.55);
  const next = hiss(1174);
  add(x, blub(330, 0.022), 0.5, at(0.01));
  add(x, blub(520, 0.014), 0.35, at(0.05));
  add(
    x,
    ring(0.2, [
      { hertz: 2870, gain: 0.5, dies: 0.03 },
      { hertz: 4420, gain: 0.35, dies: 0.02 },
      { hertz: 1390, gain: 0.3, dies: 0.016 },
    ]),
    0.42,
    at(0.19),
  );
  for (const t of [0.27, 0.33, 0.42]) add(x, blub(760 + 380 * Math.abs(next()), 0.009), 0.3, at(t));
  return peak(x, 0.6);
};

/** A ladleful of it goes over the rim and lands on a steel floor. */
export const splash = (): Samples => {
  const seconds = 0.75;
  const x = samples(seconds);
  const gush = shape(filter(whiteNoise(seconds, 1171), 'band', 1500, 0.5, false), (t) =>
    t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / 0.07),
  );
  add(x, peak(gush, 0.55));
  add(x, peak(burst(0.3, 1172, { from: 90, to: 900, dies: 0.03, rise: 0.003 }), 0.6), 1, at(0.09));
  const next = hiss(1173);
  for (let k = 0; k < 16; k++)
    add(
      x,
      blub(420 + 900 * Math.abs(next()), 0.008 + 0.012 * Math.abs(next())),
      0.32 * Math.abs(next()),
      at(0.1 + 0.42 * Math.abs(next())),
    );
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.75);
};
