import type { World } from '#kernel/index.ts';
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
import { Bicycle, type At } from './api.ts';
import { tied } from './pose.ts';
import { poseNow } from './work.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** A thumb on a lever, two loose washers that a gear flings round, and a steel cup that they hit from inside. */
const bell = (): Samples => {
  const x = samples(1.9);
  const next = hiss(1171);
  // As the gear runs down the blows come slower and softer.
  let t = 0.004;
  for (let k = 0; k < 11; k++) {
    const hard = (1 - k / 13) * (0.75 + 0.25 * Math.abs(next()));
    add(
      x,
      ring(1.5, [
        { hertz: 2093, gain: 0.7, dies: 0.34 },
        // It is not quite round, so each of its tones is two that beat.
        { hertz: 2101, gain: 0.55, dies: 0.31 },
        { hertz: 4630, gain: 0.42, dies: 0.16 },
        { hertz: 4648, gain: 0.3, dies: 0.15 },
        { hertz: 7810, gain: 0.2, dies: 0.06 },
        { hertz: 11300, gain: 0.08, dies: 0.025 },
      ]),
      0.4 * hard,
      at(t),
    );
    add(x, burst(0.012, 1172 + k, { from: 3000, dies: 0.0016 }), 0.16 * hard, at(t));
    t += 0.026 + 0.0035 * k;
  }
  // The lever goes back by itself.
  add(x, burst(0.03, 1190, { from: 900, to: 5000, dies: 0.004 }), 0.12, at(t + 0.09));
  for (let i = 0; i < 4800; i++) x[x.length - 1 - i]! *= i / 4800;
  return peak(x, 0.7);
};

/** Little claws that a wheel drags over the teeth in its hub. One turn of the wheel, so that it goes round without a seam. */
const TEETH = 18;
const TURN = 1.6;
const ticks = (): Samples => {
  const x = samples(TURN);
  const next = hiss(1191);
  for (let k = 0; k < TEETH; k++) {
    // They wear unevenly, and that is what one hears as a wheel going round.
    const hard = 0.62 + 0.26 * Math.sin((k / TEETH) * 2 * Math.PI) + 0.12 * next();
    const tick = ring(0.03, [
      { hertz: 3350 + 160 * next(), gain: 0.7, dies: 0.0035 },
      { hertz: 5900, gain: 0.5, dies: 0.0022 },
      { hertz: 1480, gain: 0.3, dies: 0.004 },
    ]);
    const when = ((k + 0.12 * next() + 1) / TEETH) % 1;
    add(x, tick, hard, Math.floor(when * x.length), true);
    // And the second claw, right after the first.
    add(x, tick, hard * 0.4, Math.floor((when + 0.006) * x.length), true);
  }
  return peak(x, 0.5);
};

/** Webbing pulled through a buckle, hand over hand, and the buckle. */
const strap = (): Samples => {
  const seconds = 0.9;
  const pulls = (t: number): number => {
    const one = (from: number, long: number): number =>
      t < from || t > from + long ? 0 : Math.sin((Math.PI * (t - from)) / long) ** 0.6;
    return one(0.02, 0.2) + 0.85 * one(0.3, 0.17);
  };
  const x = shape(
    filter(whiteNoise(seconds, 1192), 'band', 2300, 0.8, false),
    (t) =>
      // Its threads, one after the other.
      pulls(t) * (0.45 + 0.55 * Math.abs(Math.sin(Math.PI * 190 * t))),
  );
  peak(x, 0.34);
  const buckle = ring(0.18, [
    { hertz: 1840, gain: 0.6, dies: 0.016 },
    { hertz: 3270, gain: 0.45, dies: 0.011 },
    { hertz: 5480, gain: 0.25, dies: 0.006 },
    { hertz: 640, gain: 0.4, dies: 0.012 },
  ]);
  add(x, buckle, 0.75, at(0.55));
  add(x, buckle, 0.35, at(0.615));
  return peak(x, 0.55);
};

/** Fourteen kilos of tubes come to rest on two tyres: mudguards and a chain rattle, and the bell says something too. */
const rattle = (): Samples => {
  const x = samples(1.1);
  add(x, burst(0.2, 1193, { from: 70, to: 420, dies: 0.028, rise: 0.003 }), 0.6);
  const next = hiss(1194);
  for (const [t, gain] of [
    [0, 1],
    [0.075, 0.55],
    [0.13, 0.3],
    [0.21, 0.14],
  ] as const) {
    const w = 1 + 0.04 * next();
    add(
      x,
      ring(0.35, [
        // Thin sheet, bent.
        { hertz: 412 * w, gain: 0.5, dies: 0.05 },
        { hertz: 731 * w, gain: 0.42, dies: 0.042 },
        { hertz: 1187 * w, gain: 0.34, dies: 0.03 },
        { hertz: 2440 * w, gain: 0.2, dies: 0.016 },
      ]),
      0.55 * gain,
      at(t),
    );
  }
  // The chain in its case.
  for (let k = 0; k < 26; k++) {
    const t = 0.01 + 0.34 * Math.abs(next()) ** 1.5;
    const link = ring(0.012, [{ hertz: 2600 + 2600 * Math.abs(next()), gain: 1, dies: 0.0016 }]);
    add(x, link, 0.2 * (1 - t / 0.4), at(t));
  }
  add(
    x,
    ring(0.9, [
      { hertz: 2093, gain: 0.5, dies: 0.2 },
      { hertz: 2101, gain: 0.4, dies: 0.19 },
      { hertz: 4630, gain: 0.2, dies: 0.09 },
    ]),
    0.13,
    at(0.02),
  );
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.7);
};

/** Metres a wheel goes in one turn, and the turns a second the sound was made at. */
const ROUND = 2.2;
/** Metres within which it is as loud as it gets. */
const NEAR = 9;

/** A bicycle that is wheeled across a yard, strapped to a helicopter, set down on a bridge, and rung. */
export default defineAudio({
  id: 'bicycle',
  sounds: { bell, ticks, strap, rattle },
  create({ mix, sound }) {
    const wheel = mix.spot(4, 60);
    const claws = mix.loop(sound('ticks'), wheel.in);
    let was: { at: At; ties: number; x: number; z: number } | undefined;
    const once = (
      name: 'bell' | 'strap' | 'rattle',
      where: { x: number; y: number; z: number },
      gain: number,
    ): void => {
      mix.shot(sound(name), { at: where, near: NEAR, reach: 170, gain, speed: 0.97 + 0.06 * Math.random() });
    };
    const now = (
      world: World,
    ): { p: { x: number; y: number; z: number }; at: At; ties: number } | undefined => {
      const pose = poseNow(world);
      const s = world.state(Bicycle);
      return pose && { p: pose.p, at: s.at, ties: tied(s, world.time).filter(Boolean).length };
    };
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const is = now(world);
        const before = was;
        was = is && { at: is.at, ties: is.ties, x: is.p.x, z: is.p.z };
        const gone = is && before ? Math.hypot(is.p.x - before.x, is.p.z - before.z) : 0;
        const pace = is?.at === 'rolls' && before?.at === 'rolls' && gone < 1 ? gone / dt : 0;
        if (is) wheel.place(is.p.x, is.p.y + 0.35, is.p.z);
        claws.set(0.4 * Math.min(1, pace / 0.6), Math.max(0.2, (pace / ROUND) * TURN), 0.06);
        if (!is || !before) return;
        const middle = { ...is.p, y: is.p.y + 0.6 };
        if (is.ties !== before.ties && (is.at === 'aboard' || before.at === 'aboard'))
          once('strap', middle, 0.7);
        if (is.at === before.at || before.at === 'stands') return;
        // On the step it only knocks against the skid.
        if (is.at === 'aboard') once('rattle', middle, 0.55);
        else if (is.at === 'stands' || is.at === 'down') once('rattle', middle, 0.85);
      },
      event(e) {
        if (e.type === 'bicycle:bell') once('bell', e.data, 1);
      },
      reset() {
        was = undefined;
        claws.set(0);
      },
    };
  },
});
