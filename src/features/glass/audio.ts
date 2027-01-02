import type { Vec3, World } from '#kernel/index.ts';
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
import { Ground } from '#features/ground/api.ts';
import { findPerson, type Point } from '#features/people/api.ts';
import { CARRIER, Glass } from './api.ts';
import { windowAt } from './windows.ts';
import { PULLS } from './work.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** A rusty nail that has been in old wood for years: it sticks and slips, higher the further it is out, and then it is out. */
const nail = (): Samples => {
  const x = samples(0.62);
  const next = hiss(1214);
  let turn = 0;
  for (let i = 0; i < at(0.44); i++) {
    const t = i / RATE;
    turn += (330 + 420 * (t / 0.44) ** 1.6 + 40 * Math.sin(41 * t)) / RATE;
    if (turn < 1) continue;
    turn -= 1 + 0.12 * next();
    x[i] = (0.55 + 0.45 * next()) * Math.min(1, t / 0.05) * Math.min(1, (0.46 - t) / 0.06);
  }
  const shrieks = filter(x.slice(), 'band', 1750, 5, false);
  add(shrieks, filter(x.slice(), 'band', 2980, 7, false), 0.7);
  add(shrieks, filter(x, 'band', 690, 2, false), 0.5);
  peak(shrieks, 0.8);
  add(shrieks, knocks(1215, 0.5), 0.45, at(0.45));
  return peak(shrieks, 0.6);
};

/** A board that hits something: short, hollow and a little different every time. */
const knocks = (seed: number, size: number): Samples => {
  const next = hiss(seed);
  const high = 1 / size;
  const x = ring(0.16, [
    { hertz: 128 * high * (1 + 0.08 * next()), gain: 1, dies: 0.03 },
    { hertz: 305 * high * (1 + 0.08 * next()), gain: 0.75, dies: 0.022 },
    { hertz: 560 * high * (1 + 0.08 * next()), gain: 0.5, dies: 0.014 },
    { hertz: 930 * high * (1 + 0.08 * next()), gain: 0.25, dies: 0.009 },
  ]);
  add(x, burst(0.03, seed + 20, { from: 300, to: 4200, dies: 0.004 }), 0.5);
  return peak(x, 1);
};

/** The boards of a window come off and are leaned against the wall beside it, one after the other. */
const BOARDS = [
  [0, 0.55, 0.9],
  [0.07, 0.7, 0.4],
  [0.46, 0.62, 0.8],
  [0.55, 0.8, 0.3],
  [0.83, 0.5, 0.65],
  [1.2, 0.72, 0.5],
] as const;
const boards = (): Samples => {
  const x = samples(1.5);
  for (const [n, [from, size, gain]] of BOARDS.entries()) add(x, knocks(1216 + n, size), gain, at(from));
  return peak(x, 0.65);
};

/** A pane is drawn up out of its slot and the straw. */
const draws = (): Samples => {
  const long = 1.7;
  const x = samples(long);
  const straw = filter(whiteNoise(long, 1223), 'high', 3600, 0.7, false);
  const next = hiss(1224);
  let much = 0.4;
  shape(straw, (t, i) => {
    if (i % 900 === 0) much = 0.25 + 0.75 * Math.abs(next());
    return much * Math.sin(Math.PI * Math.min(1, t / long)) ** 0.8;
  });
  add(x, peak(straw, 0.3));
  // Its edge sings along the wood.
  const edge = filter(whiteNoise(long, 1225), 'band', 2350, 22, false);
  add(x, peak(edge, 0.22), 1);
  shape(x, (t) => Math.min(1, t / 0.15, (long - t) / 0.3));
  // And as it comes free it touches its neighbour.
  add(x, pane(0.03), 0.5, at(1.32));
  return peak(x, 0.5);
};

/** A big pane that is touched, for so many seconds. */
const pane = (sings: number): Samples =>
  ring(Math.max(0.08, sings * 6), [
    { hertz: 980, gain: 0.6, dies: sings },
    { hertz: 1705, gain: 0.9, dies: sings * 0.8 },
    { hertz: 2590, gain: 0.6, dies: sings * 0.55 },
    { hertz: 3810, gain: 0.3, dies: sings * 0.35 },
  ]);

/** It is put onto the sill, and then pressed home. */
const sets = (): Samples => {
  const x = samples(0.9);
  for (const [from, gain] of [
    [0, 0.9],
    [0.34, 0.45],
  ] as const) {
    add(x, pane(0.022), gain, at(from + 0.004));
    add(x, knocks(1226 + Math.round(from * 10), 0.45), gain * 0.55, at(from));
  }
  return peak(x, 0.55);
};

/** A thumb on clean glass. */
const squeak = (): Samples => {
  const x = samples(0.5);
  for (const [from, long, low, high] of [
    [0, 0.13, 1240, 1610],
    [0.21, 0.2, 1180, 1830],
  ] as const) {
    let turn = 0;
    for (let i = 0; i < at(long); i++) {
      const u = i / at(long);
      turn += (low + (high - low) * u * u) / RATE;
      // It slips a little all the time.
      const grips = 0.6 + 0.4 * Math.sin((i / RATE) * 2 * Math.PI * 83);
      const s = Math.sin(2 * Math.PI * turn) + 0.35 * Math.sin(4 * Math.PI * turn);
      x[at(from) + i] = s * grips * Math.sin(Math.PI * u) ** 0.6;
    }
  }
  return peak(x, 0.4);
};

/** How high above the ground they work, metres. */
const HIGH = 1.7;

/** What one hears of those two at the windows. */
export default defineAudio({
  id: 'glass',
  sounds: { nail, boards, draws, sets, squeak },
  create(ctx) {
    const { mix, sound } = ctx;
    const over = (world: World, { x, z }: Point, high: number): Vec3 => ({
      x,
      y: world.use(Ground).height(x, z) + high,
      z,
    });
    const shot = (
      name: 'nail' | 'boards' | 'draws' | 'sets' | 'squeak',
      spot: Vec3,
      near: number,
      gain: number,
    ): void => {
      mix.shot(sound(name), { at: spot, near, reach: 90, gain, speed: 0.95 + 0.1 * Math.random() });
    };
    /** How many nails are out of the window somebody is at, and what the one who carries the glass was at last. */
    const out = new Map<string, number>();
    let did: string | undefined;
    return {
      event(e) {
        const { world } = ctx.sim;
        if (e.type === 'glass:bare')
          shot('boards', over(world, windowAt(world, e.data.window), HIGH - 0.7), 4.5, 0.85);
        else if (e.type === 'glass:in')
          shot('sets', over(world, windowAt(world, e.data.window), HIGH), 4, 0.95);
        else if (e.type === 'glass:sealed')
          shot('squeak', over(world, windowAt(world, e.data.window), HIGH), 2.5, 0.34);
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const { hands } = world.state(Glass);
        for (const who of out.keys()) if (hands[who]?.does !== 'pulls') out.delete(who);
        for (const [who, t] of Object.entries(hands)) {
          if (t.does !== 'pulls' || t.since === null) continue;
          const now = Math.floor(((world.time - t.since) / PULLS) * 4 + 0.3);
          const before = out.get(who) ?? now;
          out.set(who, now);
          if (now > before) shot('nail', over(world, windowAt(world, t.window), HIGH), 4, 0.6);
        }
        const does = hands[CARRIER]?.does;
        const he = findPerson(world, CARRIER);
        if (does === 'lifts' && did === 'takes' && he) shot('draws', over(world, he, 1), 3, 0.7);
        did = does;
      },
      reset() {
        out.clear();
        did = undefined;
      },
    };
  },
});
