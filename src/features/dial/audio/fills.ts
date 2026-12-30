import {
  burst,
  filter,
  hiss,
  level,
  mix,
  peak,
  RATE,
  ring,
  samples,
  shape,
  whiteNoise,
  type Samples,
} from '#audio/dsp.ts';
import { crackle } from '#audio/fire.ts';
import type { Fill } from '../api.ts';
import { waltz } from './waltz.ts';

/** Everything between two stations: the hiss of the sky, and a storm somewhere that nobody here will ever see. */
export const noise = (): Samples => {
  const x = filter(filter(whiteNoise(4, 1301), 'high', 350), 'low', 2600);
  level(x, 0.16);
  const next = hiss(1302);
  for (let i = 0; i < 9; i++) {
    const far = burst(0.25, 1310 + i, {
      from: 300,
      to: 2400,
      dies: 0.02 + 0.03 * Math.abs(next()),
      rise: 0.001,
    });
    mix(x, peak(far, 0.5 + 0.3 * next()), 1, Math.round((i + 0.5 + 0.4 * next()) * (4 / 9) * RATE), true);
  }
  return level(x, 0.2);
};

/** Two waves that nearly meet whistle. Played faster or slower, that is how far apart they are. */
export const WHISTLE = 500;
export const whistle = (): Samples => {
  const x = samples(1);
  for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * WHISTLE * i) / RATE);
  return x;
};

/** Five notes on a set of bars, over and over, so that one knows where Campion is while it has nothing to say. */
const notes = (): Samples => {
  const x = samples(6);
  const bar = (note: number): Samples => {
    const hertz = 440 * 2 ** ((note - 69) / 12);
    return ring(2.4, [
      { hertz, gain: 0.6, dies: 0.7 },
      { hertz: hertz * 3.93, gain: 0.16, dies: 0.16 },
      { hertz: hertz * 9.2, gain: 0.05, dies: 0.04 },
    ]);
  };
  [67, 72, 71, 74, 67].forEach((note, i) => mix(x, bar(note), 1, Math.round((0.1 + i * 0.62) * RATE), true));
  return peak(x, 0.7);
};

/** A kitchen in which somebody has forgotten that the microphone is on: a clock, and something on the stove. */
const ticks = (): Samples => {
  const x = samples(4);
  for (let i = 0; i < 8; i++) {
    const tock = ring(0.08, [
      { hertz: i % 2 ? 1450 : 1900, gain: 0.6, dies: 0.006 },
      { hertz: i % 2 ? 620 : 760, gain: 0.4, dies: 0.012 },
    ]);
    mix(x, tock, 0.6, Math.round((i + 0.1) * 0.5 * RATE), true);
  }
  const next = hiss(1330);
  for (let i = 0; i < 46; i++) {
    const hertz = 260 + 240 * Math.abs(next());
    // A bubble rises in pitch as it gets out.
    const blub = samples(0.05);
    for (let k = 0; k < blub.length; k++) {
      const t = k / RATE;
      blub[k] =
        Math.sin(2 * Math.PI * hertz * t * (1 + 5 * t)) * Math.min(1, t / 0.004) * Math.exp(-t / 0.012);
    }
    mix(x, blub, 0.12 + 0.08 * next(), Math.floor(((i + 0.5 * next() + 0.5) / 46) * x.length), true);
  }
  return peak(x, 0.7);
};

/** The sea against iron, and four times a minute somebody strikes the bell, because it is what the ship is for. */
const bell = (): Samples => {
  const x = filter(whiteNoise(15, 1340), 'low', 700);
  level(x, 0.12);
  shape(
    x,
    (t) =>
      0.45 + 0.35 * Math.sin((2 * Math.PI * 2 * t) / 15) + 0.2 * Math.sin((2 * Math.PI * 5 * t) / 15 + 1),
  );
  const stroke = ring(5, [
    { hertz: 524, gain: 0.5, dies: 1.6 },
    { hertz: 527.5, gain: 0.3, dies: 1.5 },
    { hertz: 1246, gain: 0.3, dies: 0.7 },
    { hertz: 2110, gain: 0.16, dies: 0.25 },
  ]);
  mix(x, stroke, 0.5, RATE, true);
  mix(x, stroke, 0.42, Math.round(1.7 * RATE), true);
  return peak(x, 0.75);
};

/** Two sets made of what was lying about: they hum. */
const hum = (): Samples => {
  const x = samples(2);
  for (let i = 0; i < x.length; i++) {
    const a = (2 * Math.PI * 50 * i) / RATE;
    x[i] =
      0.2 * Math.sin(2 * a) + 0.16 * Math.sin(4 * a + 0.4) + 0.1 * Math.sin(6 * a) + 0.05 * Math.sin(12 * a);
  }
  return x;
};

/** What each station sends when nobody is at the microphone, through the loudspeaker of an old receiver. */
export const fills: Readonly<Record<Fill, () => Samples>> = {
  notes,
  stove: () => crackle(7, 1350),
  ticks,
  band: waltz,
  bell,
  hum,
};
