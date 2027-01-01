import { defineState, lerp, smoothstep, type GameEvents, type World } from '#kernel/index.ts';
import { MORNING } from '#world/heavens.ts';

/** Seconds of play an hour in the valley takes. A day of light is a good half hour. */
export const HOUR = 180;

export interface ClockData {
  /** Hours since the midnight before the first morning, and the world's time when that was right. */
  hours: number;
  since: number;
  /** While everybody sleeps: the hour it will be then, and how many seconds of play it takes to get there. */
  rush: { readonly to: number; readonly lasts: number } | null;
  /** The last half hour that struck, counted from the same midnight. */
  struck: number;
}

export const Clock = defineState<ClockData>('clock', () => ({
  hours: MORNING,
  since: 0,
  rush: null,
  struck: Math.floor(MORNING * 2),
}));

/** Hours since the midnight before the first morning. */
export const hoursAt = (world: World): number => {
  const { hours, since, rush } = world.state(Clock);
  const gone = world.time - since;
  return rush ? lerp(hours, rush.to, smoothstep(0, rush.lasts, gone)) : hours + gone / HOUR;
};

/** The time of day, 0 to 24. */
export const hourOf = (world: World): number => hoursAt(world) % 24;

/** The first day is 1. */
export const dayOf = (world: World): number => Math.floor(hoursAt(world) / 24) + 1;

/** The first time after some other at which it is this hour of the day. Both are counted like `hoursAt`. */
export const nextAt = (from: number, hour: number): number => from + ((((hour - from) % 24) + 24) % 24);

/** In how many hours it is this hour of the day next. */
export const hoursTo = (world: World, hour: number): number => nextAt(hoursAt(world), hour) - hoursAt(world);

/** Condition: it is later than the one hour of the day and not yet the other. Through midnight too. */
export const between =
  (from: number, to: number) =>
  (world: World): boolean => {
    const h = hourOf(world);
    return from <= to ? h >= from && h < to : h >= from || h < to;
  };

/** Condition for `clock:struck`: it is this hour. */
export const strikes =
  (hour: number) =>
  (_: World, e: GameEvents['clock:struck']): boolean =>
    e.hour === hour;

/** Hours are going by like seconds. */
export const rushing = (world: World): boolean => world.state(Clock).rush !== null;

/**
 * Lets time go by until the next time it is this hour of the day. It takes so many seconds of play, and everything that
 * goes by the hour goes along: the light, the mist, what people do. When it is over, `clock:passed` says so.
 */
export const passTo = (world: World, until: number, seconds = 0): void => {
  const now = hoursAt(world);
  const to = nextAt(now, until);
  if (to === now) return;
  const s = world.state(Clock);
  s.hours = now;
  s.since = world.time;
  s.rush = { to, lasts: seconds };
  if (seconds <= 0) arrive(world);
};

/** The hours have gone by. Or somebody gets up early, and as many have as it is by then. */
export const arrive = (world: World, early = false): void => {
  const s = world.state(Clock);
  if (!s.rush) return;
  const to = early ? hoursAt(world) : s.rush.to;
  const from = s.hours;
  s.hours = to;
  s.since = world.time;
  s.rush = null;
  // Nobody was awake to hear those.
  s.struck = Math.floor(to * 2 + 1e-6);
  world.emit('clock:passed', { hours: to - from, hour: to % 24 });
};

/**
 * Something that goes by the hour, such as how rough the air is: give it a few hours of the day and what it is by then,
 * in order. In between it changes evenly, through midnight too.
 */
export const daily =
  (...points: readonly (readonly [hour: number, value: number])[]) =>
  (hour: number): number => {
    const next = points.findIndex(([h]) => h > hour);
    const [h1, v1] = points.at(next)!;
    const [h0, v0] = points.at(next < 0 ? -1 : next - 1)!;
    const [first] = points[0]!;
    if (next < 0) return lerp(v0, points[0]![1], (hour - h0) / (first + 24 - h0));
    if (next === 0) return lerp(v0, v1, (hour + 24 - h0) / (h1 + 24 - h0));
    return lerp(v0, v1, (hour - h0) / (h1 - h0));
  };

/** Lamps go on a little after the sun has set, and off a little before it comes up. */
export const isDark = between(18.15, 5.85);

/** Share of the rooms people live in that have a light on. */
export const lightsOn = daily(
  ...([
    [0.5, 0.06],
    [4.5, 0.03],
    [5.5, 0.28],
    [6.5, 0.45],
    [7.6, 0],
    [16.8, 0],
    [17.6, 0.3],
    [18.6, 0.75],
    [20.5, 0.7],
    [22.5, 0.35],
  ] as const),
);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Hours went by like seconds, because everybody slept or waited. */
    'clock:passed': { hours: number; hour: number };
    /** It is this hour of the day, or half past it: 17.5 is half past five. Not for hours that rush by. */
    'clock:struck': { hour: number };
  }
  interface GameCommands {
    /** Lets time go by at once until the next time it is this hour of the day. For tools and tests. */
    'clock:pass': { until: number };
  }
}
