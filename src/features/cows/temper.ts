import {
  clamp01,
  cross3,
  hash2,
  len3,
  rotate3,
  set3,
  smoothstep,
  sub3,
  TICK,
  vec3,
  type Entity,
  type World,
} from '#kernel/index.ts';
import { Hanging } from '#features/flight/api.ts';
import { Slung, type SlungData } from '#features/hook/api.ts';
import { Body, centreOf, push, turn, type BodyData } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { cowOf, Temper, type Cow, type Mood, type TemperData, type Worry } from './api.ts';

/** From where on each of these troubles her, where it cannot get any worse, and how fast that fills her up, 1/s. */
const WORRIES = {
  /** Radians her line is off the vertical, and radians a second she turns. */
  swings: [0.13, 0.5, 0.2],
  turns: [0.5, 1.6, 0.17],
  /** The wind in her face, m/s, and metres of air under her. */
  rushes: [25, 42, 0.16],
  high: [42, 110, 0.22],
} as const satisfies Partial<Record<Worry, readonly [number, number, number]>>;
/** What she forgets again, 1/s: in the air, and with grass under her feet. */
const CALMS = 0.07;
const STANDS = 0.16;
/** What a jerk and a knock do to her, for each m/s above the first. */
const JERK = 0.09;
const KNOCK = 0.14;
/** A fit: how long, how often she kicks, how long a kick takes, and how hard it is, m/s. Afterwards there is so much left. */
const FIT = { lasts: 4.4, every: 0.55, takes: 0.16, hard: 0.75, leaves: 0.52 } as const;
/** From here on she is uneasy, and from there on calm again. */
const UNEASY = 0.5;
const EASY = 0.3;
/** Litres a second that are gone while she is uneasy, and while she kicks. She never gives less than this. */
const SOURS = { uneasy: 0.03, kicks: 0.5, least: 3 } as const;
/** Slower than this through the air is hanging about, m/s. Some cannot bear it, and begin to turn, rad/s2. */
const IDLES = [5, 9] as const;
const TWISTS = 1;
/** How stiff her legs are against falling over, and against falling at all, where nothing holds her: m/s, and 1/s. */
const UPRIGHT = { stiff: 34, calm: 9 } as const;
const FALLS = { speed: 4, brakes: 5 } as const;

const wind = vec3();
const u = vec3();
const f = vec3();

export const temperOf = ({ milk }: Cow, who: TemperData['who']): TemperData => ({
  ...{ who, nerve: 0.12, kicks: 0, kicked: 0, mood: 'calm', over: null, milk },
});

/** How much each thing fills her up at the moment, 1/s. */
const troubles = (
  world: World,
  cow: Cow,
  s: SlungData,
  b: BodyData,
): readonly (readonly [Worry, number])[] => {
  const line = s.craft === null ? undefined : world.get(s.craft, Hanging);
  const off = line ? Math.atan2(Math.hypot(line.off.x, line.off.z), Math.max(0.1, -line.off.y)) : 0;
  const speed = len3(sub3(u, b.v, windAt(wind, world, b.p)));
  const is = { swings: off, turns: Math.abs(b.w.y), rushes: speed, high: s.low };
  return (Object.keys(WORRIES) as (keyof typeof WORRIES)[]).map((w) => {
    const [from, to, much] = WORRIES[w];
    return [w, (cow.heeds[w] ?? (w === 'high' ? 0 : 1)) * much * smoothstep(from, to, is[w])] as const;
  });
};

/** She throws herself about: now this way and now that, never twice the same. */
const kick = (world: World, e: Entity, t: TemperData, b: BodyData): void => {
  const since = FIT.lasts - t.kicks;
  const n = Math.floor(since / FIT.every);
  if (since - n * FIT.every > FIT.takes) return;
  if (n >= t.kicked) {
    t.kicked = n + 1;
    world.emit('cows:kick', { who: t.who, load: e });
  }
  // Out to one side, and then to the other.
  const seed = Math.floor(world.time * 0.1);
  const a = hash2(n, e, 731 + seed) * 1.6 - 0.8;
  const side = n % 2 === 0 ? 1 : -1;
  const hard = (b.mass * FIT.hard) / FIT.takes;
  rotate3(f, b.q, set3(f, side * Math.cos(a) * hard, 0.25 * hard, Math.sin(a) * hard));
  push(b, f, centreOf(u, b));
  turn(b, set3(f, 0, (side * 0.5 * b.inertia.y) / FIT.takes, 0));
};

/** Her legs: near the ground she gets them under her, and whatever lets go of her, she comes down on them. */
const legs = (s: SlungData, b: BodyData): void => {
  if (s.craft === null && b.v.y < -FALLS.speed)
    push(b, set3(f, 0, b.mass * (9.81 + FALLS.brakes * (-FALLS.speed - b.v.y)), 0), centreOf(u, b));
  const near = s.craft === null ? 1 : smoothstep(1.3, 0.1, s.low);
  if (near === 0) return;
  rotate3(u, b.q, set3(u, 0, 1, 0));
  const lies = Math.acos(Math.max(-1, Math.min(1, u.y)));
  if (lies < 0.01 && len3(b.w) < 0.01) return;
  cross3(f, u, set3(wind, 0, 1, 0));
  const long = len3(f) || 1;
  const m = near * 0.5 * (b.inertia.x + b.inertia.z);
  const k = (m * UPRIGHT.stiff * lies) / long;
  const c = m * UPRIGHT.calm;
  turn(b, set3(f, f.x * k - b.w.x * c, 0, f.z * k - b.w.z * c));
};

const moodOf = ({ kicks, nerve, mood }: TemperData): Mood => {
  if (kicks > 0) return 'kicks';
  return nerve > (mood === 'calm' ? UNEASY : EASY) ? 'uneasy' : 'calm';
};

/** In every tick, before anything moves: how she takes it, and what she does about it. */
export const feel = (world: World): void => {
  for (const [e, t, s, b] of world.query(Temper, Slung, Body)) {
    const cow = cowOf(t.who);
    legs(s, b);
    if (!s.up) {
      t.nerve = Math.max(0, t.nerve - STANDS * TICK);
      t.kicks = 0;
      t.over = null;
    } else {
      const all = troubles(world, cow, s, b);
      const sum = all.reduce((n, [, much]) => n + much, 0);
      const worst = all.reduce((a, c) => (c[1] > a[1] ? c : a));
      if (worst[1] > 0.02) t.over = worst[0];
      const twists = cow.heeds.hangs ?? 0;
      if (twists > 0 && s.low > 1.5) {
        const idle = smoothstep(IDLES[1], IDLES[0], Math.hypot(b.v.x, b.v.z));
        turn(b, set3(f, 0, TWISTS * twists * idle * b.inertia.y, 0));
        if (idle > 0.5 && t.over === 'turns') t.over = 'hangs';
      }
      if (t.kicks > 0) {
        kick(world, e, t, b);
        t.kicks = Math.max(0, t.kicks - TICK);
        t.milk = Math.max(SOURS.least, t.milk - SOURS.kicks * TICK);
        if (t.kicks === 0) t.nerve = FIT.leaves;
      } else {
        t.nerve = clamp01(t.nerve + (sum - CALMS) * TICK);
        if (t.nerve >= 1) startle(t);
        else if (t.mood === 'uneasy') t.milk = Math.max(SOURS.least, t.milk - SOURS.uneasy * TICK);
      }
    }
    const mood = moodOf(t);
    if (mood === t.mood) continue;
    t.mood = mood;
    world.emit('cows:mood', { who: t.who, mood, over: t.over, load: e });
  }
};

/** That does it. */
export const startle = (t: TemperData): void => {
  if (t.kicks > 0) return;
  t.kicks = FIT.lasts;
  t.kicked = 0;
  t.nerve = 1;
};
/** Something has jerked at her, or struck her, with so many m/s. */
export const jolt = (world: World, load: Entity, speed: number, how: 'jerk' | 'knock'): void => {
  const t = world.get(load, Temper);
  if (!t) return;
  t.nerve = clamp01(t.nerve + Math.max(0, speed - 1) * (how === 'jerk' ? JERK : KNOCK));
};
