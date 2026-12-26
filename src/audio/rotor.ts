import { drive, filter, hiss, level, RATE, samples, sweep, whiteNoise, type Samples } from './dsp.ts';

/** What decides how a helicopter sounds. */
export interface RotorSpec {
  /** Turns a second at normal speed. */
  readonly turns: number;
  readonly blades: number;
  /** Tail rotor turns for each turn of the main rotor, and its blades. */
  readonly tailTurns: number;
  readonly tailBlades: number;
  readonly seed: number;
}

export interface RotorSounds {
  /** The deep beat of the blades. */
  readonly thump: Samples;
  /** The crack of a blade that meets the wake of the one before it. */
  readonly slap: Samples;
  /** Air rushing past the blades, left and right. */
  readonly swish: readonly [Samples, Samples];
  readonly tail: Samples;
  /** Gears between the engine and the mast, and the same gears when they carry more than they should. */
  readonly gear: Samples;
  readonly groan: Samples;
}

const TAU = 2 * Math.PI;

/**
 * Loops for one rotor. All are the same length and hold a whole number of turns, so when they start together and are
 * sped up and slowed down together they stay in step, as parts of one machine do.
 */
export const rotorSounds = (o: RotorSpec): RotorSounds => {
  // A tail rotor geared 5.2 to 1 is back where it began every five turns.
  const turns = [15, 16, 18, 20].find((n) => Number.isInteger(+(n * o.tailTurns).toFixed(6))) ?? 20;
  const seconds = turns / o.turns;
  const n = samples(seconds).length;
  const beats = turns * o.blades;
  const next = hiss(o.seed);
  // No two blades are quite the same, and you hear which is which.
  const blade = Array.from({ length: o.blades }, () => ({ gain: 1 + 0.13 * next(), late: 0.0009 * next() }));

  /** Adds something at every beat, wrapping round the end. `f` is given seconds before or after the beat. */
  const atBeats = (f: (t: number, strength: number) => number, reach: number, wild: number): Samples => {
    const x = samples(seconds);
    const r = Math.ceil(reach * RATE);
    for (let k = 0; k < beats; k++) {
      const b = blade[k % o.blades]!;
      const at = ((k + 0.5) / beats) * n + b.late * RATE;
      const strength = b.gain * (1 + wild * next());
      for (let i = Math.ceil(at - r * 0.4); i < at + r; i++)
        x[((i % n) + n) % n]! += f((i - at) / RATE, strength);
    }
    return x;
  };

  // The push of a passing blade: quick to come and slower to go. Then the airframe's own answer, which is the part
  // small loudspeakers can play.
  const push = (t: number, s: number, wide: number): number => {
    const u = t / (t < 0 ? wide * 0.6 : wide * 1.25);
    return -u * Math.exp(-0.5 * u * u) * s;
  };
  const thump = atBeats(
    (t, s) =>
      push(t, s, 0.0052) * 0.8 +
      push(t, s, 0.0021) * 0.8 +
      (t > 0
        ? 1.8 *
          s *
          (Math.exp(-t / 0.016) * Math.sin(TAU * 88 * t) +
            0.6 * Math.exp(-t / 0.009) * Math.sin(TAU * 167 * t))
        : 0),
    0.075,
    0.06,
  );
  filter(thump, 'high', 24);
  filter(thump, 'low', 900);

  const slap = atBeats(
    (t, s) =>
      push(t, s, 0.00062) + 0.62 * s * s * push(t - 0.0057, 1, 0.0005) + 0.35 * push(t + 0.0041, s, 0.0008),
    0.03,
    0.34,
  );
  const crack = whiteNoise(seconds, o.seed + 5);
  for (let i = 0; i < n; i++) {
    const u = (((i / n) * beats + 0.5) % 1) / beats;
    crack[i]! *= Math.exp(-(u * seconds) / 0.0045);
  }
  filter(crack, 'band', 1300, 0.6);
  for (let i = 0; i < n; i++) slap[i]! += crack[i]! * 0.55;
  filter(slap, 'high', 110);
  filter(slap, 'low', 3800);

  // Each blade is a moving source: its hiss rises in pitch as it comes round and falls as it leaves.
  const side = (which: 0 | 1): Samples => {
    const turnOf = (i: number): number => (i / n) * beats * TAU + which * 0.7;
    const low = sweep(
      whiteNoise(seconds, o.seed + 11 + which),
      (i) => 560 * (1 + 0.42 * Math.cos(turnOf(i))),
      0.9,
    );
    const high = sweep(
      whiteNoise(seconds, o.seed + 21 + which),
      (i) => 2100 * (1 + 0.3 * Math.cos(turnOf(i))),
      0.8,
    );
    const x = samples(seconds);
    for (let i = 0; i < n; i++) {
      const near = 0.5 + 0.5 * Math.cos(turnOf(i) - 0.5);
      x[i] = (0.2 + 0.8 * near * near) * low[i]! + (0.08 + 0.92 * near * near * near) * high[i]! * 0.32;
    }
    return x;
  };
  const swish = [side(0), side(1)] as const;

  // The tail rotor's buzz, chopped by the main rotor's wake.
  const tail = samples(seconds);
  const tailBeats = Math.round(turns * o.tailTurns * o.tailBlades);
  const phases = Array.from({ length: 26 }, () => next() * Math.PI);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const chop = 0.72 + 0.28 * Math.cos(a * beats + 1);
    let v = 0;
    for (let h = 1; h <= 26; h++)
      v +=
        (Math.sin(a * tailBeats * h + phases[h - 1]!) * (h % o.tailBlades === 0 ? 1 : 0.8)) / (3 + h) ** 0.9;
    tail[i] = v * chop;
  }
  filter(tail, 'high', 90);

  // Tooth after tooth. Whole numbers a turn, so they close the loop too.
  const gear = samples(seconds);
  for (const [teeth, gain] of [
    [131, 1],
    [262, 0.42],
    [347, 0.5],
    [523, 0.26],
    [809, 0.14],
  ] as const) {
    const start = next() * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU * turns;
      gear[i]! +=
        gain * (0.7 + 0.2 * Math.cos(a + teeth) + 0.1 * Math.cos(a * o.blades)) * Math.sin(a * teeth + start);
    }
  }

  // Too much load bends the teeth, and the coarse ones start to growl.
  const groan = samples(seconds);
  for (const [teeth, gain] of [
    [31, 1],
    [62, 0.8],
    [93, 0.62],
    [131, 0.5],
    [217, 0.3],
  ] as const) {
    const start = next() * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU * turns;
      groan[i]! +=
        gain *
        (0.55 + 0.3 * Math.cos(a * 2 + teeth) + 0.15 * Math.cos(a * o.blades)) *
        Math.sin(a * teeth + start);
    }
  }
  drive(groan, 1.7);
  filter(groan, 'high', 110);
  filter(groan, 'low', 2400);

  return {
    thump: level(thump, 0.24),
    slap: level(slap, 0.16),
    swish: level(swish, 0.16),
    tail: level(tail, 0.18),
    gear: level(gear, 0.2),
    groan: level(groan, 0.2),
  };
};

/** A small turbine at full speed: thin tones from its stages in a stream of hiss. Slowed down, it is one winding up. */
export const turbineWhine = (seed: number): Samples => {
  const seconds = 3;
  const x = samples(seconds);
  const next = hiss(seed);
  for (const [hertz, gain] of [
    [2870, 1],
    [5740, 0.3],
    [8230, 0.42],
    [11210, 0.16],
  ] as const) {
    // Wanders by a hair, in whole waves, so that the loop closes.
    const slow = 1 + Math.floor(Math.abs(next()) * 3);
    const cycles = Math.round(hertz * seconds);
    const start = next() * Math.PI;
    for (let i = 0; i < x.length; i++) {
      const a = (i / x.length) * TAU;
      x[i]! +=
        gain *
        (0.8 + 0.2 * Math.cos(a * (slow + 2))) *
        Math.sin(a * cycles + start + 0.9 * Math.sin(a * slow));
    }
    const breath = filter(whiteNoise(seconds, seed + hertz), 'band', hertz, 26);
    for (let i = 0; i < x.length; i++) x[i]! += breath[i]! * gain * 2.2;
  }
  const air = filter(whiteNoise(seconds, seed + 3), 'high', 3600);
  for (let i = 0; i < x.length; i++) x[i]! += air[i]! * 0.5;
  return level(x, 0.12);
};

/** Burning fuel leaving through a short pipe, left and right. */
export const exhaustRoar = (seed: number): readonly [Samples, Samples] => {
  const one = (k: number): Samples => {
    const seconds = 3.5;
    const x = filter(filter(whiteNoise(seconds, seed + k), 'low', 380), 'high', 60);
    const flutter = filter(whiteNoise(seconds, seed + 7), 'low', 9);
    const f = 0.3 / Math.max(1e-6, Math.sqrt(flutter.reduce((a, v) => a + v * v, 0) / flutter.length));
    for (let i = 0; i < x.length; i++) x[i]! *= 1 + flutter[i]! * f;
    return x;
  };
  return level([one(1), one(2)] as const, 0.2);
};
