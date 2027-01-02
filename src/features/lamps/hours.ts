import { lerp, smoothstep, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { DRUM, OIL, TOWN } from '#features/oil/api.ts';
import { useUp } from '#features/stock/api.ts';
import { Lamps, lighted, outWithPole, type LampsData } from './api.ts';
import { onStreet } from './posts.ts';

/** Hours from the noon of an evening until the first of them burns out: the one that was lit first. */
const STREETS = { out: 10, apart: 0.11 } as const;
/** Those round the field burn until the morning. Nobody knows who may still come. */
const FIELDS = { out: 18.5, apart: 0.07 } as const;

/**
 * Without oil so many of those who would have a light on sit in somebody else's kitchen. With it they go home and light
 * their own, one after the other, over so many seconds from when the first lamp burns in the street.
 */
const KITCHENS = 0.5;
const GO_HOME = 150;

/** When that one burns out, for an evening, counted like `hoursAt`. */
const burnsUntil = (lamp: number, evening: number): number => {
  const { out, apart } = onStreet(lamp) ? STREETS : FIELDS;
  return 12 + 24 * evening + out + apart * lamp;
};

/** One of them burns from now on, unless it is too late for that. */
export const light = (world: World, s: LampsData, lamp: number, since = world.time): void => {
  const until = burnsUntil(lamp, s.evening);
  s.lit[lamp] = until > hoursAt(world) ? { since, until } : null;
};

/** Oil for that evening. Every evening takes a drum, or what is left in the last. */
export const fill = (world: World, s: LampsData, evening: number, by: string): boolean => {
  if (useUp(world, TOWN, OIL, DRUM) === 0) return false;
  s.evening = evening;
  s.by = by;
  s.evenings++;
  return true;
};

/** How many of the rooms of Sorrel have something to burn. */
export const share = (world: World): number => {
  if (!lighted(world)) return KITCHENS;
  const first = world.state(Lamps).lit[0];
  if (first) return lerp(KITCHENS, 1, smoothstep(0, GO_HOME, world.time - first.since));
  // Before the first is lit, and once it has burnt out.
  return outWithPole(world) ? KITCHENS : 1;
};

/** Whatever has no oil left goes out. */
export const burn = (world: World): void => {
  const s = world.state(Lamps);
  const now = hoursAt(world);
  for (const [lamp, f] of s.lit.entries()) {
    if (!f || f.until > now) continue;
    s.lit[lamp] = null;
    world.emit('lamps:out', { lamp, left: s.lit.filter((q) => q !== null).length });
  }
};
