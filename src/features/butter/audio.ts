import { clamp, smoothstep, TAU } from '#kernel/index.ts';
import {
  burst,
  filter,
  hiss,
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
import { slosh, splash } from '#audio/pot.ts';
import { trembles } from '#features/cargo/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { Butter, stuffOf, type Stuff } from './api.ts';
import { troughOf } from './churn.ts';
import { lidOf } from './meet.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** Something soft and heavy falls against a board from the inside. */
const thump = (seed: number, size: number): Samples => {
  const next = hiss(seed);
  const x = ring(0.3, [
    { hertz: (86 / size) * (1 + 0.07 * next()), gain: 1, dies: 0.045 },
    { hertz: (171 / size) * (1 + 0.07 * next()), gain: 0.6, dies: 0.03 },
    { hertz: (318 / size) * (1 + 0.07 * next()), gain: 0.22, dies: 0.016 },
  ]);
  add(
    x,
    filter(burst(0.2, seed + 40, { from: 60, to: 620, dies: 0.018, rise: 0.004 }), 'low', 700, 0.7, false),
    0.8,
  );
  return peak(x, 0.8);
};

/** A hammer under the edge of a lid: the box answers, and the nail gives a little. */
const blow = (): Samples => {
  const x = samples(0.5);
  add(
    x,
    ring(0.4, [
      { hertz: 142, gain: 1, dies: 0.06 },
      { hertz: 286, gain: 0.7, dies: 0.045 },
      { hertz: 611, gain: 0.5, dies: 0.022 },
      { hertz: 1240, gain: 0.25, dies: 0.01 },
    ]),
  );
  add(x, burst(0.05, 1301, { from: 400, to: 5200, dies: 0.004 }), 0.7);
  // It sticks and slips on the way, higher than wood.
  const squeaks = samples(0.16);
  const next = hiss(1302);
  let turn = 0;
  for (let i = 0; i < squeaks.length; i++) {
    const u = i / squeaks.length;
    turn += (520 + 560 * u) / RATE;
    if (turn < 1) continue;
    turn -= 1 + 0.15 * next();
    squeaks[i] = (0.6 + 0.4 * next()) * Math.sin(Math.PI * u);
  }
  add(x, peak(filter(squeaks, 'band', 2250, 5, false), 0.34), 1, at(0.03));
  return peak(x, 0.7);
};

/** The last nail lets go, three boards jump, and are put down on their edge and leaned against the side. */
const lid = (): Samples => {
  const long = 1.5;
  const x = samples(long);
  add(x, blow(), 0.7);
  for (const [n, [from, gain, size]] of (
    [
      [0.05, 0.8, 0.62],
      [0.11, 0.45, 0.7],
      [0.72, 0.9, 0.85],
      [0.98, 0.55, 0.6],
      [1.04, 0.3, 0.66],
    ] as const
  ).entries())
    add(x, thump(1310 + n, size), gain, at(from));
  // The grass that it comes down on.
  const grass = shape(
    filter(whiteNoise(0.3, 1320), 'band', 2600, 0.6, false),
    (t) => Math.sin((Math.PI * t) / 0.3) ** 2,
  );
  add(x, peak(grass, 0.1), 1, at(0.62));
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.75);
};

/** What is whipped only breathes: the air that goes in and out of it, and no knocking any more. */
const fluff = (): Samples => {
  const seconds = 2.4;
  const x = filter(filter(whiteNoise(seconds, 1330), 'low', 420, 0.7), 'high', 90, 0.7);
  shape(x, (t) => 0.25 + 0.75 * Math.sin((TAU * 5 * t) / seconds) ** 4);
  return peak(x, 0.32);
};

/** Forty litres are more than a pot. */
const HEAVY = 0.68;
/** Seconds between two lumps that come down, when it shakes as hard as it can and when it hardly does. */
const KNOCKS = [0.11, 0.8] as const;
const LUMPS = ['small', 'middle', 'big'] as const;
/** So loud, and how much bigger the lumps sound when it is nearly done. */
const LOUD: Readonly<Record<Stuff, number>> = { cream: 0, whipped: 0, lumps: 0.75, butter: 1 };

/** Nobody can see into a box with a lid on it. One can hear what has become of it. */
export default defineAudio({
  id: 'butter',
  sounds: {
    slosh,
    splash,
    fluff,
    small: () => thump(1340, 0.62),
    middle: () => thump(1341, 0.8),
    big: () => thump(1342, 1.05),
    blow,
    lid,
  },
  create(of) {
    const { mix, sound } = of;
    const box = mix.spot(15, 120);
    const runs = mix.loop(sound('slosh'), box.in);
    const breathes = mix.loop(sound('fluff'), box.in);
    let knock = 0;
    const quiet = (): void => {
      runs.set(0, HEAVY, 0.2);
      breathes.set(0, 1, 0.2);
    };
    return {
      frame({ world, dt }) {
        if (dt <= 0) return;
        const has = troughOf(world);
        const b = has && world.get(has.entity, Body);
        if (!has || !b) {
          quiet();
          return;
        }
        const { churned } = world.state(Butter);
        const stuff = stuffOf(churned);
        const much = trembles(has.craft.read);
        box.place(b.p.x, b.p.y, b.p.z);
        // It gets slower and lower as it gets thicker, and then there is nothing left that runs.
        const thin = 1 - smoothstep(0.15, 0.45, churned);
        const wet = stuff === 'cream' ? thin : smoothstep(0.86, 1, churned) * 0.6;
        runs.set(1.25 * wet * smoothstep(0.08, 0.9, much), HEAVY * (0.82 + 0.18 * thin), 0.12);
        breathes.set((stuff === 'whipped' ? 0.8 : 0) * smoothstep(0.2, 0.9, much), 1, 0.2);
        knock -= dt;
        if (LOUD[stuff] === 0 || much < 0.15 || knock > 0) return;
        const hard = clamp(much, 0, 1);
        knock = (KNOCKS[1] + (KNOCKS[0] - KNOCKS[1]) * hard) * (0.5 + Math.random());
        const [low, high] = stuff === 'lumps' ? [0, 2] : [1, 3];
        const which = LUMPS[low + Math.floor(Math.random() * (high - low))] ?? 'middle';
        mix.shot(sound(which), {
          ...{ at: b.p, near: 15, speed: 0.88 + 0.24 * Math.random() },
          gain: LOUD[stuff] * (0.35 + 0.65 * hard) * (0.6 + 0.4 * Math.random()),
        });
      },
      event(e) {
        const { world } = of.sim;
        if (e.type === 'butter:blow')
          mix.shot(sound('blow'), { at: e.data, near: 5, gain: 0.6, speed: 0.94 + 0.12 * Math.random() });
        else if (e.type === 'butter:opened') {
          const p = lidOf(world);
          if (p)
            mix.shot(sound('lid'), {
              at: { ...p, y: world.use(Ground).height(p.x, p.z) + 0.5 },
              near: 5,
              gain: 0.75,
            });
        } else if (e.type === 'butter:spilt') {
          const has = troughOf(world);
          const b = has && world.get(has.entity, Body);
          if (b)
            mix.shot(sound('splash'), { at: b.p, near: 15, gain: 0.55, speed: 0.78 + 0.1 * Math.random() });
        }
      },
      reset() {
        quiet();
        knock = 0;
      },
    };
  },
});
