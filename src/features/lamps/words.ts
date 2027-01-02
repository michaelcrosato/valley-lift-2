import type { ContentEntry, GameEvents, World } from '#kernel/index.ts';
import { dayOf, hourOf, isDark, strikes } from '#features/clock/api.ts';
import { mine } from '#features/flight/api.ts';
import { onNet } from '#features/net/api.ts';
import { TOWN } from '#features/oil/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { remark } from '#features/talk/api.ts';
import { HELPER, hers, Lamps, lighted, LIGHTER, MOTHER, STREET } from './api.ts';
import { inKitchen } from './square.ts';

/** What is said about the lamps of Sorrel: a good deal on the first evening, and hardly anything after that. */

type Lit = GameEvents['lamps:lit'];
const calls = onNet(TOWN);
/** The sun is still up at this hour. */
const SUNNY = 17.8;

const first = (_: World, e: { readonly evenings: number }): boolean => e.evenings === 1;
const later = (_: World, e: { readonly evenings: number }): boolean => e.evenings > 1;
const by = (who: string, count: number) => (_: World, e: Lit) => e.who === who && e.count === count;
const his = (_: World, e: { readonly who: string }): boolean => e.who === LIGHTER;
const isHers = (_: World, e: { readonly who: string }): boolean => e.who === MOTHER;

/** Round the field they burn. */
const field = (world: World): boolean =>
  world
    .state(Lamps)
    .lit.slice(STREET)
    .some((f) => f !== null);
/** No oil, and all of them, or all but one, really are where there is some. */
const without = (world: World): boolean => calls(world) && inKitchen(world) > 3;
const before = (world: World): boolean => world.state(Lamps).evenings === 0;
/** Down in the town, and not in pieces. */
const stands = (world: World): boolean => {
  const you = playerAt(world);
  return you?.place === TOWN && !you.craft.wrecked;
};
/** He would hear her without a radio. */
const HEARS = 250;
const elsewhere = (world: World): boolean => {
  const he = findPerson(world, LIGHTER);
  const { x, z } = world.define(PLACES, TOWN);
  return he !== undefined && Math.hypot(he.x - x, he.z - z) > HEARS;
};

export const words: readonly ContentEntry[] = [
  remark('lamps.early', {
    on: 'lamps:filled',
    who: ['dagny', LIGHTER],
    when: [first, calls, his, (world) => hourOf(world) < SUNNY],
    once: true,
  }),
  remark('lamps.one', { on: 'lamps:lit', who: 'tilda', when: [first, calls, by(LIGHTER, 1)], after: 2.2 }),
  remark('lamps.three', { on: 'lamps:lit', who: 'tilda', when: [first, calls, by(LIGHTER, 3)], after: 1 }),
  remark('lamps.five', { on: 'lamps:lit', who: 'tilda', when: [first, calls, by(LIGHTER, 5)], after: 1 }),
  remark('lamps.six', {
    on: 'lamps:lit',
    who: ['ylva', 'dagny', 'ylva'],
    when: [first, calls, by(LIGHTER, 6)],
    after: 3,
  }),
  remark('lamps.four', {
    on: 'lamps:lit',
    who: 'tilda',
    when: [first, calls, by(HELPER, 4), (world) => !hers(world)],
    after: 1,
  }),
  remark('lamps.given', { on: 'lamps:home', who: ['dagny', LIGHTER], when: [first, calls, his], after: 9 }),

  remark('lamps.again', {
    on: 'lamps:home',
    who: LIGHTER,
    ways: 5,
    when: [later, calls, his],
    urgency: 'chat',
  }),
  remark('lamps.counted', {
    on: 'lamps:counted',
    who: 'tilda',
    ways: 5,
    when: [later, calls, (world) => !hers(world)],
    urgency: 'chat',
    after: 2,
  }),
  // He is out flying, or at the camp. She kept a light in one window for him for two years.
  remark('lamps.hers', {
    on: 'lamps:lit',
    who: ['tilda', LIGHTER],
    when: [calls, by(MOTHER, 1), elsewhere],
    once: true,
    after: 1.5,
  }),
  remark('lamps.hers.again', {
    on: 'lamps:home',
    who: 'tilda',
    ways: 3,
    when: [later, calls, isHers, elsewhere],
    urgency: 'chat',
  }),
  remark('lamps.dark', {
    on: 'clock:struck',
    who: 'tilda',
    when: [strikes(19), without, before],
    once: true,
    after: 20,
  }),
  remark('lamps.out', {
    on: 'clock:struck',
    who: 'tilda',
    when: [strikes(19), without, (world) => !before(world)],
    once: dayOf,
    after: 20,
  }),
  remark('lamps.night', {
    on: 'landmark:in',
    who: 'dagny',
    when: [(_, e) => e.id === TOWN, isDark, field, lighted, calls],
    once: true,
  }),
  remark('lamps.between', {
    on: 'flight:landed',
    who: 'tilda',
    when: [mine, isDark, field, calls, stands],
    once: true,
    after: 2.5,
  }),
];
