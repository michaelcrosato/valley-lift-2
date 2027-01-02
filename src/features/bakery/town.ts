import type { World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import type { Errand, PersonData, Point } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { inStock } from '#features/stock/api.ts';
import type { BakeryData } from './api.ts';
import { lights, LONG } from './oven.ts';

/** Who works there and where, and what everybody in town knows about it. */

export const TOWN = 'sorrel';
/** He bakes, and she sells. */
export const BAKER = 'oleg';
export const SELLER = 'hedda';
/** Nobody was ever there before her. */
export const FIRST = 'tilda';
export const LOAF = 'loaf';
export const SACK = 'sack';
export const SELLS_AT = 'bakery';
export const OVEN = 'oven';
export const COUNTER = 'counter';

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const spot = (world: World, name: string): Errand => {
  const p = world.define(PLACES, TOWN);
  return standAt(p, p.spots![name]!);
};
export const isAt = (world: World, p: PersonData, name: string): boolean =>
  p.way.length === 0 && far(p, spot(world, name)) < 0.25;

export const flour = (world: World): number => inStock(world, TOWN, 'flour');
const last = (s: BakeryData): number => s.batch?.lit ?? -Infinity;
/** He has flour, and it is time. */
export const wants = (world: World, s: BakeryData, now = hoursAt(world)): boolean =>
  lights(now, last(s), flour(world));
/** There has been no bread for a long time. */
export const isRare = (s: BakeryData, now: number): boolean => now - last(s) > LONG;
/** Something is in the oven, or about to be. */
export const baking = (s: BakeryData): boolean => s.batch !== null && !s.out;

/** Flour has come. If he bakes it now and they went without for long enough, everybody knows within a minute. */
export const hear = (world: World, s: BakeryData): void => {
  const now = hoursAt(world);
  if (s.news === null && isRare(s, now) && wants(world, s)) s.news = now;
};
