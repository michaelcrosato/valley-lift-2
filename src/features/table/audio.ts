import { clamp01, smoothstep, TAU, vec3, type Vec3, type World } from '#kernel/index.ts';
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
import { fromSite } from '#world/site.ts';
import { Craft } from '#features/flight/api.ts';
import { Slung } from '#features/hook/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { Table, type At, type TableData } from './api.ts';
import { CRATE, crateAt, FALLS, spotIn, tinsUnder } from './camp.ts';
import { CREAKS, hangs, tosses } from './load.ts';
import { RIM } from './pose.ts';
import { poseNow } from './porter.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);
/** Lets the end of it run out, so that nothing breaks off. */
const fades = (x: Samples, seconds = 0.05): Samples => {
  const n = at(seconds);
  for (let i = 0; i < n; i++) x[x.length - 1 - i]! *= i / n;
  return x;
};

/** Seven boards of oak as wide as a man is long to the shoulders, struck through a leg: low, short, and not quite one tone. */
const top = (much: number): Samples =>
  ring(0.5, [
    { hertz: 92, gain: 0.8 * much, dies: 0.055 },
    { hertz: 147, gain: 0.62, dies: 0.06 },
    { hertz: 263, gain: 0.42, dies: 0.04 },
    { hertz: 431, gain: 0.25, dies: 0.024 },
    { hertz: 812, gain: 0.12, dies: 0.011 },
  ]);

/** It gets its feet on the ground, one after the other, and the last one is a little short. */
const stands = (): Samples => {
  const x = samples(0.95);
  for (const [t, gain, high] of [
    [0, 1, 1],
    [0.055, 0.7, 1.06],
    [0.13, 0.55, 0.96],
    [0.27, 0.3, 1.18],
  ] as const) {
    const blow = top(1);
    add(x, high === 1 ? blow : faster(blow, high), gain, at(t));
    add(x, burst(0.09, 1201 + at(t), { from: 90, to: 1500, dies: 0.011 }), 0.45 * gain, at(t));
  }
  return peak(fades(x), 0.75);
};
/** The same, played faster. */
const faster = (x: Samples, by: number): Samples =>
  samples(x.length / RATE / by).map((_, i) => x[Math.min(x.length - 1, Math.round(i * by))]!);

/** Seconds that one turn of it takes in the sound below. */
const TURN = 4;
/** Thirty kilos on a rim as wide as a thumb, over gravel. There are seven boards in it, and one hears where each begins. */
const rolls = (): Samples => {
  const next = hiss(1210);
  const low = shape(
    filter(whiteNoise(TURN, 1211), 'low', 210, 0.9),
    (t) => 0.75 + 0.25 * Math.sin((TAU * t) / TURN),
  );
  const x = level(low, 0.17);
  const grit = samples(TURN);
  for (let k = 0; k < 520; k++) {
    const hertz = 1300 + 3200 * Math.abs(next());
    add(
      grit,
      ring(0.02, [{ hertz, gain: 1, dies: 0.0022 }]),
      0.15 + 0.85 * Math.abs(next()) ** 3,
      Math.floor(Math.abs(next()) * grit.length),
      true,
    );
  }
  add(x, level(grit, 0.03));
  // On a circle the seams of straight boards are not the same way apart.
  for (let k = 1; k < 7; k++) {
    const angle = Math.acos(1 - (2 * k) / 7) / TAU;
    for (const turn of [angle, 1 - angle])
      add(x, top(0.5), 0.085 + 0.02 * next(), Math.floor(turn * x.length), true);
  }
  return level(x, 0.18);
};

/** A crate that is shoved over the ground, empty but for a shelf. */
const scrapes = (): Samples => {
  const seconds = 2.2;
  const next = hiss(1220);
  const x = samples(seconds);
  // It sticks and lets go, some fifteen times a second.
  let t = 0;
  while (t < seconds) {
    const hard = 0.4 + 0.6 * Math.abs(next());
    add(
      x,
      ring(0.13, [
        { hertz: 176, gain: 0.7, dies: 0.022 },
        { hertz: 318, gain: 0.5, dies: 0.016 },
        { hertz: 655, gain: 0.24, dies: 0.009 },
      ]),
      hard,
      at(t),
      true,
    );
    t += 0.045 + 0.045 * Math.abs(next());
  }
  level(x, 0.13);
  return level(add(x, level(filter(whiteNoise(seconds, 1221), 'band', 1100, 0.7), 0.09)), 0.16);
};

/** One of them falls on its side. It is a box, so it says more about that than a board would. */
const topples = (): Samples => {
  const x = samples(0.9);
  add(
    x,
    ring(0.6, [
      { hertz: 118, gain: 0.8, dies: 0.07 },
      { hertz: 201, gain: 0.6, dies: 0.055 },
      { hertz: 344, gain: 0.44, dies: 0.034 },
      { hertz: 590, gain: 0.26, dies: 0.02 },
      { hertz: 1240, gain: 0.12, dies: 0.008 },
    ]),
  );
  add(x, burst(0.2, 1230, { from: 60, to: 1900, dies: 0.02 }), 0.6);
  add(x, faster(x.slice(0, at(0.4)), 1.2), 0.22, at(0.16));
  return peak(fades(x), 0.8);
};

/** A bolt that was meant for a cart, turning in oak: dry, and slower each time before it slips again. */
const groans = (): Samples => {
  const x = samples(0.75);
  const next = hiss(1240);
  let t = 0.01;
  for (let k = 0; k < 46 && t < 0.62; k++) {
    const hertz = 540 + 6 * k + 30 * next();
    add(
      x,
      ring(0.05, [
        { hertz, gain: 0.7, dies: 0.006 },
        { hertz: hertz * 2.17, gain: 0.45, dies: 0.004 },
        { hertz: hertz * 4.4, gain: 0.2, dies: 0.002 },
        { hertz: 210, gain: 0.3, dies: 0.01 },
      ]),
      Math.sin((Math.PI * t) / 0.64) ** 0.7,
      at(t),
    );
    t += 0.0085 + 0.00042 * k + 0.0016 * Math.abs(next());
  }
  return peak(fades(x), 0.6);
};

/** Air under a square metre of oak, and then under the other side of it. */
const whump = (): Samples => {
  const x = shape(filter(whiteNoise(0.5, 1250), 'low', 150, 1.1, false), (t) =>
    t < 0.05 ? (t / 0.05) ** 2 : Math.exp(-(t - 0.05) / 0.075),
  );
  peak(x, 0.8);
  const edge = shape(filter(whiteNoise(0.5, 1251), 'band', 520, 0.8, false), (t) =>
    t < 0.06 ? (t / 0.06) ** 3 : Math.exp(-(t - 0.06) / 0.05),
  );
  return peak(fades(add(x, peak(edge, 0.3))), 0.8);
};

/** It gives. First the wood along its grain, then the bolt. */
const cracks = (): Samples => {
  const x = samples(1.1);
  const next = hiss(1260);
  for (let k = 0; k < 9; k++) {
    const hard = k === 4 ? 1 : 0.2 + 0.3 * Math.abs(next());
    add(
      x,
      burst(0.08, 1261 + k, { from: 500, to: 7000, dies: k === 4 ? 0.012 : 0.003 }),
      hard,
      at(0.012 * k),
    );
  }
  add(x, top(1), 0.7, at(0.05));
  add(
    x,
    ring(0.7, [
      { hertz: 1710, gain: 0.5, dies: 0.09 },
      { hertz: 2875, gain: 0.35, dies: 0.06 },
      { hertz: 5230, gain: 0.18, dies: 0.03 },
    ]),
    0.3,
    at(0.052),
  );
  return peak(fades(x), 0.85);
};

/** A tin of beans on a tin of beans. */
const tin = (): Samples =>
  peak(
    fades(
      add(
        ring(0.22, [
          { hertz: 640, gain: 0.6, dies: 0.02 },
          { hertz: 1530, gain: 0.5, dies: 0.017 },
          { hertz: 2710, gain: 0.35, dies: 0.011 },
          { hertz: 4900, gain: 0.15, dies: 0.006 },
        ]),
        burst(0.05, 1270, { from: 200, to: 4000, dies: 0.004 }),
        0.5,
      ),
    ),
    0.55,
  );

/** Metres within which it is as loud as it gets: beside one, and up there, where a rotor is in between. */
const [NEAR, ALOFT] = [9, 26] as const;
/** Radians a second from which on one hears it beat the air, and between two of its creaks at least so many seconds. */
const [BEATS, RESTS] = [2.6, 1.1] as const;

/** What a table has to say, on its rim, on its legs and on a line, and two crates that have to make room for it. */
export default defineAudio({
  id: 'table',
  sounds: { stands, rolls, scrapes, topples, groans, whump, cracks, tin },
  create({ mix, sound }) {
    const wheel = mix.spot(4, 90);
    const rim = mix.loop(sound('rolls'), wheel.in);
    const floor = mix.spot(4, 90);
    const shoved = mix.loop(sound('scrapes'), floor.in);
    let was: { at: At; rolled: number; moved: number; tins: number } | undefined;
    /** Which way it was turning over, and how long ago it creaked. */
    let [way, since] = [0, 0];

    const quiet = (): void => {
      was = undefined;
      way = since = 0;
      rim.set(0);
      shoved.set(0);
    };
    /** It beats the air each time it turns back, and its bolt minds. */
    const dances = (dt: number, s: TableData, body: BodyData, fast: number): void => {
      since += dt;
      const { x, z } = body.w;
      const now = Math.abs(x) > Math.abs(z) ? Math.sign(x) : 2 * Math.sign(z);
      const much = tosses(body);
      if (now === way || much < BEATS) return;
      way = now;
      const wind = smoothstep(8, 26, fast);
      const hard = smoothstep(BEATS, 7, much) * wind;
      const here = { at: body.p, near: ALOFT };
      if (hard > 0.05)
        mix.shot(sound('whump'), {
          ...here,
          gain: 0.9 * hard,
          speed: 0.92 + 0.16 * Math.random(),
          echo: 0.15,
        });
      if (s.leg && s.loose > CREAKS && since > RESTS) {
        since = 0;
        mix.shot(sound('groans'), { ...here, gain: 0.35 + 0.45 * s.loose, speed: 0.9 + 0.2 * Math.random() });
      }
    };
    const hung = (dt: number, world: World, s: TableData): void => {
      if (s.load === null) return;
      const slung = world.get(s.load, Slung);
      const body = world.get(s.load, Body);
      if (!slung || !body || slung.craft === null || !hangs(slung)) return;
      const craft = world.get(slung.craft, Craft);
      if (craft) dances(dt, s, body, craft.read.airspeed);
    };
    /** Which of them she is at, and where it is. */
    const crate = (world: World, moved: number): Vec3 => {
      const spot = spotIn(world);
      const { x, z } = crateAt(moved < 1 ? 0 : 1, moved);
      const on = fromSite(spot, x, z);
      const y = poseNow(world)?.p.y ?? world.state(Table).stood?.y ?? 0;
      return vec3(on.x, y + CRATE.deep / 2, on.z);
    };

    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const s = world.state(Table);
        const before = was;
        const tins = tinsUnder(s, world.time);
        was = { at: s.at, rolled: s.rolled, moved: s.moved, tins };
        const pose = poseNow(world);
        const turned = s.at === 'rolls' && before?.at === 'rolls' ? Math.abs(s.rolled - before.rolled) : 0;
        const pace = turned < 1 ? (turned * RIM) / dt : 0;
        if (pose) wheel.place(pose.p.x, pose.p.y - RIM, pose.p.z);
        rim.set(0.75 * smoothstep(0.05, 0.8, pace), Math.max(0.3, (pace / RIM / TAU) * TURN), 0.08);
        hung(dt, world, s);

        const gone = before ? s.moved - before.moved : 0;
        const slides = s.hers.does === 'shoves' && gone > 0 && gone < 0.5 && s.moved % 1 > FALLS;
        shoved.set(slides ? 0.6 * clamp01(gone / dt / 0.3) : 0, 0.95, 0.07);
        if (!before) return;
        if (gone > 0) {
          const spot = crate(world, s.moved);
          floor.place(spot.x, spot.y, spot.z);
          const fell = before.moved % 1 < FALLS && s.moved % 1 >= FALLS;
          if (fell && gone < 0.5)
            mix.shot(sound('topples'), { at: spot, near: NEAR, reach: 220, gain: 0.8, echo: 0.1 });
        }
        if (tins === before.tins + 1 && pose)
          mix.shot(sound('tin'), { at: pose.p, near: NEAR, reach: 90, gain: 0.5, speed: 0.9 + 0.03 * tins });
      },
      event(e) {
        if (e.type === 'table:stands')
          mix.shot(sound('stands'), {
            at: e.data,
            near: NEAR,
            reach: 220,
            gain: 0.8,
            speed: 0.98 + 0.04 * Math.random(),
          });
        else if (e.type === 'table:leg')
          mix.shot(sound('cracks'), { at: e.data, near: ALOFT, gain: 1, echo: 0.6 });
      },
      reset: quiet,
    };
  },
});
