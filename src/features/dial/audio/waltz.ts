import { burst, drive, mix, peak, RATE, samples, type Samples } from '#audio/dsp.ts';

/** Seconds for one beat of the three in a bar. */
const BEAT = 0.37;
const BAR = Math.round(3 * BEAT * RATE);
const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** One bar of the tune, as notes and how many beats each lasts. 69 is the A of a tuning fork, and 0 is a breath. */
type Bar = readonly (readonly [note: number, beats: number])[];
/** What the others play under it: the bass note, and three for the beats after it. */
type Under = readonly [bass: number, ...chord: number[]];

const F: Under = [41, 57, 60, 65];
const C7: Under = [36, 58, 60, 64];
const Bb: Under = [46, 58, 62, 65];
const G7: Under = [43, 59, 62, 65];

const FIRST: readonly (readonly [Under, Bar])[] = [
  [
    F,
    [
      [69, 1.5],
      [72, 0.5],
      [77, 1],
    ],
  ],
  [
    F,
    [
      [76, 1],
      [74, 1],
      [72, 1],
    ],
  ],
  [
    C7,
    [
      [70, 1.5],
      [74, 0.5],
      [79, 1],
    ],
  ],
  [
    C7,
    [
      [77, 1],
      [76, 1],
      [74, 1],
    ],
  ],
  [
    C7,
    [
      [76, 1.5],
      [79, 0.5],
      [82, 1],
    ],
  ],
  [
    C7,
    [
      [81, 1],
      [79, 1],
      [76, 1],
    ],
  ],
  [
    F,
    [
      [77, 2],
      [72, 1],
    ],
  ],
  [
    F,
    [
      [69, 2],
      [0, 1],
    ],
  ],
];
const SECOND: readonly (readonly [Under, Bar])[] = [
  [
    Bb,
    [
      [74, 2],
      [77, 1],
    ],
  ],
  [
    Bb,
    [
      [82, 2],
      [81, 1],
    ],
  ],
  [
    F,
    [
      [81, 1],
      [79, 1],
      [77, 1],
    ],
  ],
  [F, [[72, 3]]],
  [
    G7,
    [
      [71, 2],
      [74, 1],
    ],
  ],
  [
    G7,
    [
      [79, 2],
      [77, 1],
    ],
  ],
  [
    C7,
    [
      [76, 1],
      [77, 1],
      [78, 1],
    ],
  ],
  [
    C7,
    [
      [79, 2],
      [72, 1],
    ],
  ],
];

/** Every second sample is worked out and used twice. An old receiver has nothing up there where one would hear that. */
const STEP = 2;

/** A clarinet: every second overtone is missing, and it wavers a little once a note has settled. */
const reed = (note: number, seconds: number): Samples => {
  const x = samples(seconds);
  const w = (2 * Math.PI * hertz(note)) / RATE;
  let a = 0;
  for (let i = 0; i < x.length; i += STEP) {
    const t = i / RATE;
    a += STEP * w * (1 + 0.005 * Math.min(1, t / 0.4) * Math.sin(2 * Math.PI * 5.4 * t));
    const swell =
      Math.min(1, t / 0.03) *
      Math.min(1, (seconds - t) / 0.05) *
      (0.85 + 0.15 * Math.sin((Math.PI * t) / seconds));
    x[i] = x[i + 1] =
      swell * (Math.sin(a) + 0.42 * Math.sin(3 * a) + 0.2 * Math.sin(5 * a) + 0.06 * Math.sin(6 * a));
  }
  return x;
};

/** Something with strings: a corner at the start, and gone before the next. */
const string = (note: number, seconds: number, dies: number): Samples => {
  const x = samples(seconds);
  const w = (2 * Math.PI * hertz(note)) / RATE;
  for (let i = 0; i < x.length; i += STEP) {
    const t = i / RATE;
    const loud = Math.min(1, t / 0.006) * Math.exp(-t / dies) * Math.min(1, (seconds - t) / 0.02);
    x[i] = x[i + 1] =
      loud *
      (Math.sin(w * i) + 0.6 * Math.sin(2 * w * i) + 0.35 * Math.sin(3 * w * i) + 0.15 * Math.sin(4 * w * i));
  }
  return x;
};

const played = (part: readonly (readonly [Under, Bar])[]): Samples => {
  const x = samples((part.length * BAR) / RATE);
  const brush = burst(0.12, 41, { from: 1800, to: 7000, dies: 0.03, rise: 0.004 });
  part.forEach(([[bass, ...chord], bar], n) => {
    const at = n * BAR;
    mix(x, string(bass, 0.7, 0.3), 0.5, at);
    for (const beat of [1, 2]) {
      // The second beat comes a little early, as it does by the sea.
      const then = at + Math.round((beat - (beat === 1 ? 0.07 : 0)) * BEAT * RATE);
      for (const note of chord) mix(x, string(note, 0.3, 0.12), 0.17, then);
      mix(x, brush, 0.1, then);
    }
    let from = at;
    for (const [note, beats] of bar) {
      if (note > 0) mix(x, reed(note, beats * BEAT), 0.34, from);
      from += Math.round(beats * BEAT * RATE);
    }
  });
  return x;
};

/** The dance band of the Hotel Miramar. It knows one waltz, and plays it once through and begins again. */
export const waltz = (): Samples => {
  const first = played(FIRST);
  const second = played(SECOND);
  const x = samples((4 * FIRST.length * BAR) / RATE);
  [first, first, second, first].forEach((part, i) => mix(x, part, 1, i * FIRST.length * BAR));
  // Through the wall between the dance floor and the microphone.
  return peak(drive(peak(x, 1), 1.2), 0.8);
};
