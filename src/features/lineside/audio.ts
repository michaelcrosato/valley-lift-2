import { TAU, type Vec3, type World } from '#kernel/index.ts';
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
import { defineAudio } from '#audio/feature.ts';
import { crackle } from '#audio/fire.ts';
import { dip, lid } from '#audio/pot.ts';
import { answers } from '#audio/wire.ts';
import { Ground } from '#features/ground/api.ts';
import { atHand, findPerson } from '#features/people/api.ts';
import { Telegraph } from '#features/telegraph/api.ts';
import { Lineside, type Does, type LinesideData } from './api.ts';
import { cartAt } from './cart.ts';
import { fire } from './fire.ts';
import { COUNTS, shareOf, SLIDES } from './steps.ts';
import { HE } from './work.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** A ladder, two boxes and a can on a cart without springs, whose wheels have iron on them. */
const rattle = (): Samples => {
  const seconds = 4;
  const x = samples(seconds);
  const next = hiss(1133);
  const anywhere = (): number => Math.floor(Math.abs(next()) * x.length);
  for (let k = 0; k < 74; k++) {
    const hertz = 170 + 420 * Math.abs(next());
    const knock = ring(0.12, [
      { hertz, gain: 0.8, dies: 0.022 },
      { hertz: hertz * 2.3, gain: 0.4, dies: 0.013 },
      { hertz: hertz * 4.6, gain: 0.16, dies: 0.006 },
    ]);
    add(x, knock, 0.12 + 0.88 * Math.abs(next()) ** 2.5, anywhere(), true);
  }
  for (let k = 0; k < 15; k++) {
    const hertz = 1900 + 1700 * Math.abs(next());
    const iron = ring(0.16, [
      { hertz, gain: 0.5, dies: 0.028 },
      { hertz: hertz * 1.63, gain: 0.3, dies: 0.016 },
    ]);
    add(x, iron, 0.1 + 0.3 * Math.abs(next()), anywhere(), true);
  }
  level(x, 0.11);
  return level(add(x, level(filter(whiteNoise(seconds, 1134), 'band', 210, 0.8), 0.04)), 0.12);
};

/** Wood on wood, and once more, and a last time. */
const wood = (): Samples => {
  const x = samples(0.42);
  const knock = add(
    ring(0.24, [
      { hertz: 287, gain: 0.8, dies: 0.03 },
      { hertz: 449, gain: 0.55, dies: 0.024 },
      { hertz: 871, gain: 0.34, dies: 0.013 },
      { hertz: 1530, gain: 0.18, dies: 0.008 },
    ]),
    burst(0.03, 1136, { from: 300, to: 5200, dies: 0.0035 }),
    0.5,
  );
  for (const [t, gain] of [
    [0, 1],
    [0.062, 0.42],
    [0.135, 0.2],
  ] as const)
    add(x, knock, gain, at(t));
  return peak(x, 0.75);
};

/** Half a ladder, up along the other half: dry wood that sticks and lets go. */
const slide = (): Samples => {
  const seconds = 0.8;
  const x = filter(filter(whiteNoise(seconds, 1137), 'band', 880, 1.1, false), 'high', 260, 0.7, false);
  shape(
    x,
    (t) =>
      Math.sin((Math.PI * Math.min(t, 0.62)) / 0.62) ** 0.7 *
      (0.35 + 0.65 * Math.abs(Math.sin(TAU * 27 * t)) ** 3),
  );
  peak(x, 0.4);
  const stop = ring(0.15, [
    { hertz: 342, gain: 0.7, dies: 0.018 },
    { hertz: 790, gain: 0.4, dies: 0.01 },
    { hertz: 1900, gain: 0.2, dies: 0.005 },
  ]);
  return peak(add(x, stop, 0.6, at(0.6)), 0.6);
};

/** Seven metres of green spruce on its way up: it complains. */
const groan = (): Samples => {
  const x = samples(1.2);
  const next = hiss(1140);
  const gap = (t: number): number =>
    (0.012 + 0.04 * Math.abs(t / 1.05 - 0.6)) * (0.8 + 0.4 * Math.abs(next()));
  for (let t = 0.02; t < 1.05; t += gap(t)) {
    const hertz = 190 + 120 * t;
    add(
      x,
      ring(0.09, [
        { hertz, gain: 0.7, dies: 0.017 },
        { hertz: hertz * 2.7, gain: 0.42, dies: 0.011 },
        { hertz: hertz * 5.2, gain: 0.16, dies: 0.006 },
      ]),
      Math.sin((Math.PI * t) / 1.1) * (0.4 + 0.6 * Math.abs(next())),
      at(t),
    );
  }
  return peak(x, 0.6);
};

/** It stands, and all of its weight goes into the ground. */
const thump = (): Samples => {
  const x = samples(0.8);
  add(x, burst(0.5, 1138, { from: 36, to: 230, dies: 0.075, rise: 0.004 }), 1);
  add(
    x,
    ring(0.5, [
      { hertz: 61, gain: 0.9, dies: 0.1 },
      { hertz: 97, gain: 0.5, dies: 0.07 },
      { hertz: 214, gain: 0.25, dies: 0.04 },
    ]),
    0.6,
  );
  // Earth that runs down after it.
  const next = hiss(1139);
  for (let k = 0; k < 46; k++) {
    const t = 0.05 + 0.6 * Math.abs(next()) ** 1.6;
    add(
      x,
      ring(0.01, [{ hertz: 1300 + 2800 * Math.abs(next()), gain: 1, dies: 0.0018 }]),
      0.1 * (1 - t / 0.7),
      at(t),
    );
  }
  return peak(x, 0.85);
};

/** A tarpaulin that is shaken out. */
const canvas = (): Samples => {
  const seconds = 1.3;
  const next = hiss(1141);
  const beats = [0.06, 0.3, 0.47, 0.72, 0.95].map(
    (t) => [t + 0.03 * next(), 0.5 + 0.5 * Math.abs(next())] as const,
  );
  const swell = (t: number): number =>
    beats.reduce(
      (sum, [when, hard]) =>
        sum + (t < when ? 0 : hard * Math.min(1, (t - when) / 0.012) * Math.exp(-(t - when) / 0.055)),
      0,
    );
  const low = shape(filter(whiteNoise(seconds, 1142), 'low', 520, 0.9, false), swell);
  const high = shape(filter(whiteNoise(seconds, 1143), 'band', 2400, 0.6, false), (t) => swell(t) ** 1.4);
  const x = add(peak(low, 0.8), peak(high, 0.4));
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.7);
};

/** One stone against another. */
const stone = (): Samples =>
  peak(
    add(
      ring(0.12, [
        { hertz: 1270, gain: 0.7, dies: 0.008 },
        { hertz: 2180, gain: 0.5, dies: 0.006 },
        { hertz: 3890, gain: 0.3, dies: 0.004 },
      ]),
      burst(0.1, 1144, { from: 120, to: 2600, dies: 0.012 }),
      0.8,
    ),
    0.7,
  );

/** A match, and what it is for. */
const match = (): Samples => {
  const seconds = 1.1;
  const scrape = shape(filter(whiteNoise(seconds, 1145), 'band', 5400, 0.9, false), (t) =>
    t < 0.13 ? Math.sin((Math.PI * t) / 0.13) : 0,
  );
  const flare = shape(filter(whiteNoise(seconds, 1146), 'band', 1500, 0.4, false), (t) =>
    t < 0.12 ? 0 : Math.min(1, (t - 0.12) / 0.05) * Math.exp(-(t - 0.17) / 0.26),
  );
  const x = add(peak(scrape, 0.6), peak(flare, 0.7));
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.6);
};

/** The handle of a lantern, on a hook or off it. */
const clink = (): Samples => {
  const x = samples(0.5);
  const tap = ring(0.34, [
    { hertz: 2640, gain: 0.7, dies: 0.05 },
    { hertz: 4150, gain: 0.5, dies: 0.032 },
    { hertz: 6310, gain: 0.25, dies: 0.016 },
    { hertz: 910, gain: 0.3, dies: 0.02 },
  ]);
  add(x, tap, 1);
  add(x, tap, 0.45, at(0.085));
  add(x, tap, 0.2, at(0.14));
  return peak(x, 0.6);
};

type Name =
  | ('rattle' | 'wood' | 'slide' | 'groan' | 'thump' | 'canvas' | 'stone' | 'match' | 'tap')
  | ('crackles' | 'clink' | 'lid' | 'dip');
/** Where a sound comes from: his hands, the top of the pole he is busy with, or its foot. */
type From = 'hands' | 'top' | 'foot';
/** What there is to hear while he is at something: after which share of it, how loud, and how high. */
type Heard = readonly [share: number, sound: Name, gain: number, speed: number, from?: From];

const LADDER_UP: readonly Heard[] = [
  ...[0, 1, 2, 3].map((k): Heard => [(k * SLIDES) / 4 + 0.01, 'slide', 0.42, 0.94 + 0.05 * k]),
  [0.97, 'wood', 0.85, 0.86, 'top'],
];
const HEARD: Partial<Record<Does, readonly Heard[]>> = {
  raises: [
    [0.07, 'wood', 0.25, 0.7],
    [0.3, 'groan', 0.4, 1],
    [0.52, 'groan', 0.5, 0.86],
    [0.74, 'groan', 0.42, 0.92],
    [0.97, 'thump', 1, 1, 'foot'],
  ],
  takes: [[0.36, 'wood', 0.5, 1.12]],
  leans: [
    [0.55, 'wood', 0.55, 0.95],
    [0.98, 'wood', 0.5, 0.82],
  ],
  slides: LADDER_UP,
  lowers: LADDER_UP.map(([share, ...rest]): Heard => [1 - share + 0.005, ...rest]),
  stows: [[0.66, 'wood', 0.55, 1.04]],
  // He knocks on it to hear whether it holds, and it answers from the last pole he was at.
  ties: [[0.92, 'tap', 0.5, 1.2]],
  twists: [[0.92, 'tap', 0.6, 1]],
  unloads: [[0.4, 'canvas', 0.25, 1.25]],
  pitches: [
    [0.06, 'canvas', 0.5, 0.94],
    [0.3, 'canvas', 0.55, 1.03],
    [0.52, 'wood', 0.25, 1.5],
    [0.66, 'canvas', 0.35, 1.1],
    [0.86, 'wood', 0.2, 1.7],
  ],
  lights: [
    ...[0.05, 0.14, 0.24, 0.33, 0.43].map((share, k): Heard => [
      share,
      'stone',
      0.4,
      0.86 + 0.09 * ((k * 7) % 4),
    ]),
    [0.53, 'wood', 0.22, 1.6],
    [0.6, 'wood', 0.18, 1.8],
    [0.7, 'match', 0.35, 1],
  ],
  opens: [[0.5, 'wood', 0.2, 1.9]],
  folds: [[0.6, 'wood', 0.2, 1.8]],
  packs: [
    [0.08, 'wood', 0.2, 1.6],
    [0.2, 'canvas', 0.5, 0.9],
    [0.5, 'canvas', 0.35, 1.12],
  ],
  loads: [[0.6, 'wood', 0.35, 0.9]],
  // His lantern comes off the cart, or goes back.
  rises: [[0.55, 'clink', 0.4, 1]],
  clears: [[0.55, 'clink', 0.4, 0.93]],
  collects: [[0.5, 'wood', 0.35, 0.78]],
  counts: [
    [0.004, 'wood', 0.3, 0.7],
    [0.1, 'lid', 0.42, 0.95],
    ...[0, 1, 2, 3, 4, 5, 6].map((k): Heard => [
      COUNTS[0] + ((k + 0.4) / 7) * (COUNTS[1] - COUNTS[0]),
      'dip',
      0.5,
      0.93 + 0.04 * ((k * 3) % 5),
    ]),
    [0.95, 'lid', 0.5, 1.04],
  ],
  serves: [
    [0.004, 'wood', 0.3, 0.72],
    [0.14, 'lid', 0.4, 0.98],
    ...[0.42, 0.6, 0.78].map((share, k): Heard => [share, 'dip', 0.5, 0.86 + 0.05 * k]),
  ],
};

/** Metres within which it is as loud as it gets. */
const NEAR = 11;
/** The ladder and the wire are that far up a pole. */
const HIGH = 6.6;

/** Emil at work beside the road, and his fire. */
export default defineAudio<Name>({
  id: 'lineside',
  sounds: {
    ...{ rattle, wood, slide, groan, thump, canvas, stone, match, clink, lid, dip },
    tap: () => answers(46, 1.9, 1147),
    crackles: () => crackle(5, 1150),
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const cart = mix.spot(6, 130);
    const rolls = mix.loop(sound('rattle'), cart.in);
    const hearth = mix.spot(5, 90);
    const flames = mix.loop(sound('crackles'), hearth.in);
    let rolled: number | undefined;
    let was: { does: Does; share: number } | undefined;
    let wait = 0;

    const from = (world: World, s: LinesideData, where: From): Vec3 | undefined => {
      const p = findPerson(world, HE);
      const pole = s.pole === null ? undefined : world.use(Telegraph).line.poles[s.pole];
      if (where !== 'hands' && pole) return { ...pole, y: pole.y + (where === 'top' ? HIGH : 0) };
      return p && atHand(world, p);
    };
    const steps = (world: World, s: LinesideData): void => {
      const now = { does: s.does, share: shareOf(world, s) };
      const before = was?.does === now.does ? was.share : 0;
      was = now;
      for (const [share, name, gain, speed, where] of HEARD[now.does] ?? [])
        if (before < share && share <= now.share) {
          const spot = from(world, s, where ?? 'hands');
          if (!spot) return;
          mix.shot(sound(name), {
            at: spot,
            near: NEAR,
            reach: 160,
            gain,
            speed: speed * (0.96 + 0.08 * Math.random()),
          });
        }
    };

    return {
      frame({ dt, world }) {
        const s = world.state(Lineside);
        if (dt === 0 || !s.cart) return;
        const pace = Math.max(0, s.cart.rolled - (rolled ?? s.cart.rolled)) / dt;
        rolled = s.cart.rolled;
        const c = cartAt(s.cart);
        cart.place(c.x, (c.y ?? world.use(Ground).height(c.x, c.z)) + 0.7, c.z);
        rolls.set(0.8 * Math.min(1, pace / 1.2) ** 0.8, 0.8 + 0.18 * Math.min(pace, 1.5), 0.12);
        steps(world, s);
        if ((wait -= dt) > 0) return;
        wait = 0.25;
        if (s.hearth)
          hearth.place(s.hearth.x, world.use(Ground).height(s.hearth.x, s.hearth.z) + 0.3, s.hearth.z);
        flames.set(0.6 * fire(world, s), 1, 0.8);
      },
      reset() {
        rolled = was = undefined;
        wait = 0;
        rolls.set(0);
        flames.set(0);
      },
    };
  },
});
