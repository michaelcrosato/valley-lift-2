import { defineState, lerp, type World } from '#kernel/index.ts';
import { MORNING } from '#world/heavens.ts';

/** Seconds of play an hour in the valley takes. A day of light is a good half hour. */
export const HOUR = 180;

export interface ClockData {
  /** Hours since the midnight before the first morning, and the world's time when that was right. */
  hours: number;
  since: number;
}

export const Clock = defineState<ClockData>('clock', () => ({ hours: MORNING, since: 0 }));

/** Hours since the midnight before the first morning. */
export const hoursAt = (world: World): number => {
  const s = world.state(Clock);
  return s.hours + (world.time - s.since) / HOUR;
};

/** The time of day, 0 to 24. */
export const hourOf = (world: World): number => hoursAt(world) % 24;

/** The first day is 1. */
export const dayOf = (world: World): number => Math.floor(hoursAt(world) / 24) + 1;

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
export const isDark = (world: World): boolean => {
  const hour = hourOf(world);
  return hour > 18.15 || hour < 5.85;
};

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
    /** Hours went by at once, because everybody slept or waited. */
    'clock:passed': { hours: number; hour: number };
  }
  interface GameCommands {
    /** Lets time go by until the next time it is this hour of the day. */
    'clock:pass': { until: number };
  }
}
