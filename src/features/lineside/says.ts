import type { ContentEntry, GameEvents, World } from '#kernel/index.ts';
import { dayOf, isDark } from '#features/clock/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { workingOn } from '#features/jobs/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { Wires } from '#features/telegraph/api.ts';
import { Lineside, type Does } from './api.ts';
import { fedToday, SUPPER } from './supper.ts';
import { HE, left } from './work.ts';

type Pole = GameEvents['lineside:pole'];
/** Condition: he has done at least so many poles, and not yet so many. */
const between =
  (from: number, to = Infinity) =>
  (_: World, { count }: Pole): boolean =>
    count >= from && count < to;
const does =
  (...what: readonly Does[]) =>
  (world: World): boolean =>
    what.includes(world.state(Lineside).does);

/** How far the player is from him, metres. */
const away = (world: World): number => {
  const p = findPerson(world, HE);
  const you = playerAt(world);
  return p && you ? Math.hypot(p.x - you.x, p.z - you.z) : Infinity;
};
const nearHim =
  (metres: number) =>
  (world: World): boolean =>
    away(world) < metres;
const flies = (world: World): boolean => playerCraft(world)?.craft.read.landed === false;
/** You have not come because of his supper. */
const byTheWay = (world: World): boolean =>
  !workingOn(SUPPER)(world) && !fedToday(world, world.state(Lineside));
const rainOnHim = (world: World): boolean => {
  const p = findPerson(world, HE);
  return p !== undefined && rainAt(world, p.x, p.z) > 0.25;
};

/** What there is to say about it. Most of it by Emil, who has nobody else to talk to. */
export const says: readonly ContentEntry[] = [
  remark('lineside.begun', {
    on: 'lineside:begun',
    who: [HE, 'dagny', HE],
    params: (world) => ({ n: left(world) }),
    once: true,
    after: 5,
    urgency: 'chat',
  }),
  remark('lineside.cart', { on: 'watch', who: HE, when: [does('takes')], once: true, urgency: 'chat' }),
  remark('lineside.first', {
    on: 'lineside:pole',
    who: HE,
    when: [between(1, 2), (_, e) => e.new],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.spruce', {
    on: 'lineside:pole',
    who: HE,
    when: [between(2, 9), (_, e) => e.new],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.strip', { on: 'lineside:pole', who: HE, when: [between(3)], once: true, urgency: 'chat' }),
  remark('lineside.cuts', {
    on: 'lineside:pole',
    who: HE,
    when: [between(5), (world) => world.state(Wires).count > 0, said('lineside.strip')],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.knees', {
    on: 'lineside:pole',
    who: HE,
    when: [between(10, 30), said('lineside.strip')],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.count', {
    on: 'lineside:pole',
    who: 'dagny',
    when: [between(18, 40)],
    params: (_, e) => ({ n: e.count }),
    once: true,
    after: 4,
    urgency: 'chat',
  }),
  remark('lineside.half', {
    on: 'lineside:pole',
    who: HE,
    when: [between(35, 48), () => true],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.rungs', {
    on: 'lineside:pole',
    who: HE,
    when: [between(50, 67)],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.last', {
    on: 'lineside:pole',
    who: [HE, 'dagny', HE],
    when: [(_, e) => e.left === 0, () => true, () => true],
    once: true,
  }),

  remark('lineside.camp', { on: 'lineside:camp', who: HE, once: true }),
  remark('lineside.evening', {
    on: 'lineside:camp',
    who: HE,
    ways: 3,
    when: [said('lineside.camp', 200)],
    every: 1500,
    urgency: 'chat',
  }),
  remark('lineside.morning', {
    on: 'watch',
    who: HE,
    when: [does('packs'), said('lineside.camp')],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.night', {
    on: 'watch',
    who: HE,
    when: [does('rests'), isDark, flies, nearHim(170), byTheWay],
    once: dayOf,
    after: 2,
    urgency: 'chat',
  }),

  remark('lineside.blown', { on: 'lineside:blown', who: HE, when: [(_, e) => !e.up], every: 120 }),
  remark('lineside.blown.up', { on: 'lineside:blown', who: HE, when: [(_, e) => e.up], every: 240 }),
  remark('lineside.blown.again', {
    on: 'lineside:blown',
    who: HE,
    when: [(_, e) => e.up, said('lineside.blown.up', 20)],
    every: 120,
  }),
  remark('lineside.waits', { on: 'lineside:waits', who: HE, every: 90 }),
  remark('lineside.back', {
    on: 'lineside:back',
    who: HE,
    params: (_, e) => ({ m: Math.max(10, Math.round(e.metres / 10) * 10) }),
  }),
  remark('lineside.went', {
    on: 'lineside:went',
    who: HE,
    when: [(_, e) => e.poles > 2],
    params: (_, e) => ({ n: e.poles }),
    after: 14,
    urgency: 'chat',
  }),
  remark('lineside.rain', {
    on: 'watch',
    who: HE,
    when: [does('climbs', 'hauls', 'twists', 'comes', 'fetches'), rainOnHim],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.visit', {
    on: 'flight:landed',
    who: HE,
    when: [mine, nearHim(75), (world) => world.state(Lineside).poles >= 2, byTheWay],
    once: true,
    after: 1.5,
  }),
  remark('lineside.visit.again', {
    on: 'flight:landed',
    who: HE,
    ways: 2,
    when: [mine, nearHim(75), said('lineside.visit', 300), byTheWay],
    every: 900,
    after: 1.5,
  }),
  remark('lineside.calls', {
    on: 'landmark:in',
    who: 'ylva',
    when: [(_, e) => e.id === 'six-arch', (world) => world.state(Lineside).poles >= 9, () => true],
    once: true,
  }),
];
