import type { GameEvents, World } from '#kernel/index.ts';
import { dayOf } from '#features/clock/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { Coats, type Coat } from '#features/heron/api.ts';
import { idle } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { resting } from '#features/rest/api.ts';
import { answered, remark, said, unsaid } from '#features/talk/api.ts';
import { Painted } from './api.ts';
import { EMPTY, SHE, tubIn } from './brush.ts';
import { colourOf, paintIn, PAINTS, type Paint } from './dyes.ts';
import { HE, met, offers } from './sale.ts';

const SORREL = 'sorrel';
/** With more than that of a side done nobody asks where the rest is, and with less it is a nose. */
const ALL = 0.9;
const NOSE = 0.3;
/** One side is that much further along than the other. */
const UNEVEN = 0.3;
/** Nobody brings home more than that of a tub by accident. */
const GOOD = 0.85;
/** Seconds in which one still smells it. */
const WET = 540;

/** The newest paint on the helicopter you fly. */
const coat = (world: World): Coat | undefined => {
  const you = playerCraft(world);
  return you && world.get(you.entity, Coats)?.list.at(-1);
};
const painted = (world: World): boolean => {
  const c = coat(world);
  return c !== undefined && c.left + c.right > 0.16;
};
const is =
  (paint: Paint) =>
  (world: World): boolean =>
    coat(world)?.colour === colourOf(paint);
/** All round. */
const whole = (world: World): boolean => {
  const c = coat(world);
  return c !== undefined && Math.min(c.left, c.right) > ALL;
};
const uneven = (world: World): boolean => {
  const c = coat(world);
  return c !== undefined && Math.abs(c.left - c.right) > UNEVEN;
};
/** Once for each new look of it. */
const look = (world: World): number => world.state(Painted).changes;
const fresh = (world: World): boolean => world.time - world.state(Painted).since < WET;
/** You leave her there with a brush and with something still in the tub. */
const unfinished = (world: World): boolean => {
  const tub = playerAt(world)?.place === HOME ? tubIn(world, HOME) : undefined;
  const paint = tub && paintIn(tub.kind);
  return paint !== undefined && is(paint)(world) && painted(world);
};

const enters =
  (id: string) =>
  (world: World, e: GameEvents['landmark:in']): boolean =>
    e.id === id && e.craft === playerCraft(world)?.entity;
const awake = (world: World): boolean => !resting(world);

type Home = GameEvents['paint:home'];
const left =
  (from: number, to = 2) =>
  (_: World, e: Home): boolean =>
    e.left > from && e.left <= to;
type Done = GameEvents['paint:done'];
const goes =
  (from: number, to = 2) =>
  (_: World, e: Done): boolean =>
    Math.min(e.left, e.right) > from && Math.min(e.left, e.right) <= to;

const TAKES = ['take', 'no'] as const;
/** He comes back to it tomorrow. */
const today = (world: World): number => dayOf(world);

/** What people say about it. Hardly anybody says that it is beautiful. */
export const remarks = [
  ...PAINTS.map((paint) =>
    remark(`paint.offer.${paint}`, {
      on: 'watch',
      who: HE,
      when: [offers(paint)],
      once: today,
      ask: { answers: TAKES, seconds: 22 },
    }),
  ),
  ...PAINTS.flatMap((paint) => [
    remark(`paint.take.${paint}`, {
      on: 'radio:answered',
      who: [HE, HE],
      when: [answered(`paint.offer.${paint}`, 'take')],
    }),
    remark(`paint.no.${paint}`, {
      on: 'radio:answered',
      who: HE,
      when: [answered(`paint.offer.${paint}`, 'no')],
    }),
  ]),
  remark('paint.back', {
    on: 'watch',
    who: HE,
    when: [met, painted, whole, (world) => playerAt(world)!.craft.read.landedFor > 4],
    once: look,
  }),
  remark('paint.back.some', {
    on: 'watch',
    who: HE,
    when: [met, painted, (world) => playerAt(world)!.craft.read.landedFor > 4],
    once: look,
  }),

  remark('paint.home.good', { on: 'paint:home', who: SHE, when: [left(GOOD)], after: 0.6 }),
  remark('paint.home.some', { on: 'paint:home', who: SHE, when: [left(0.35, GOOD)], ways: 2, after: 0.6 }),
  remark('paint.home.little', { on: 'paint:home', who: SHE, when: [left(EMPTY, 0.35)], after: 0.6 }),
  remark('paint.home.empty', { on: 'paint:home', who: SHE, when: [left(-1, EMPTY)], after: 0.6 }),
  remark('paint.begin', { on: 'paint:begin', who: SHE, when: [(_, e) => !e.again], once: true, after: 3 }),
  remark('paint.begin.next', {
    on: 'paint:begin',
    who: SHE,
    when: [(_, e) => !e.again, said('paint.begin')],
    ways: 2,
    after: 3,
    urgency: 'chat',
  }),
  remark('paint.begin.again', {
    on: 'paint:begin',
    who: SHE,
    when: [(_, e) => e.again],
    every: 240,
    after: 3,
    urgency: 'chat',
  }),
  remark('paint.rain', { on: 'paint:rain', who: SHE, every: 600, after: 1 }),
  remark('paint.off', { on: 'flight:liftoff', who: SHE, when: [mine, unfinished], after: 2 }),
  remark('paint.off.half', { on: 'flight:liftoff', who: SHE, when: [mine, unfinished, uneven], after: 2 }),

  remark('paint.done', { on: 'paint:done', who: SHE, when: [goes(ALL)], after: 1 }),
  remark('paint.done.weld', {
    on: 'paint:done',
    who: SHE,
    when: [goes(ALL), (_, e) => e.paint === 'weld'],
    after: 1,
  }),
  remark('paint.done.green', {
    on: 'paint:done',
    who: SHE,
    when: [goes(ALL), (_, e) => e.paint === 'green'],
    after: 1,
  }),
  remark('paint.done.some', { on: 'paint:done', who: SHE, when: [goes(NOSE, ALL)], after: 1 }),
  remark('paint.done.nose', { on: 'paint:done', who: SHE, when: [goes(-1, NOSE)], after: 1 }),

  ...PAINTS.map((paint) =>
    remark(`paint.seen.${paint}`, {
      on: 'landmark:in',
      who: 'tilda',
      when: [enters(SORREL), onNet(SORREL), painted, is(paint), whole, (world) => !blind(world, SORREL)],
      once: look,
    }),
  ),
  remark('paint.seen.half', {
    on: 'landmark:in',
    who: 'tilda',
    when: [enters(SORREL), onNet(SORREL), painted, uneven, () => true, (world) => !blind(world, SORREL)],
    once: look,
  }),
  remark('paint.seen.some', {
    on: 'landmark:in',
    who: 'tilda',
    when: [enters(SORREL), onNet(SORREL), painted, (world) => !blind(world, SORREL)],
    once: look,
  }),
  remark('paint.bridge', {
    on: 'landmark:in',
    who: 'ylva',
    when: [enters('six-arch'), painted, idle, said('narrows.mother')],
    once: look,
  }),
  remark('paint.bridge.woad', {
    on: 'landmark:in',
    who: 'ylva',
    when: [enters('six-arch'), painted, idle, said('narrows.mother'), is('woad'), whole],
    once: look,
  }),
  // He had to touch it.
  remark('paint.wet', {
    on: 'watch',
    who: 'casper',
    when: [
      ...[painted, fresh, awake, unsaid('paint.wet')],
      (world) => {
        const you = playerAt(world);
        const he = findPerson(world, 'casper');
        return (
          you?.craft.read.landed === true &&
          you.place !== HOME &&
          he !== undefined &&
          !he.aboard &&
          Math.hypot(he.x - you.x, he.z - you.z) < 12
        );
      },
    ],
    once: true,
  }),
];
