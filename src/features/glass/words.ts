import type { ContentEntry, GameEvents, World } from '#kernel/index.ts';
import { Hold, type Crate } from '#features/cargo/api.ts';
import { isDark } from '#features/clock/api.ts';
import { mine, playerCraft, type CraftData } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { Jobs, perJob } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { goalOf, playerAt } from '#features/places/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { CRATES, Glass, GLASS, HELPER, HOLDS, LOADS, TOWN } from './api.ts';
import { WINDOWS } from './windows.ts';

/** What is said about the glass: Dagny listens to it in the air, and Tilda tells what becomes of it. */

const calls = onNet(TOWN);
const ALL = CRATES * HOLDS;

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean =>
  LOADS.includes(e.job.about);
const nth = (n: number) => (_: World, e: { readonly job: { readonly about: string } }) =>
  e.job.about === LOADS[n];
/** That load has been asked for before. It was laid aside then, or it never got there. */
const CALLS = ['glass.call', 'glass.call.second', 'glass.call.last'];
const called = (world: World, e: { readonly job: { readonly about: string } }): boolean =>
  said(CALLS[LOADS.indexOf(e.job.about)] ?? '', 60)(world);
const lost = (world: World, e: { readonly job: { readonly about: string } }): boolean =>
  world.state(Glass).load === e.job.about;
const paid = (_: World, e: GameEvents['jobs:paid']): boolean => LOADS.includes(e.slip.job.about);
const flying = (world: World): boolean => {
  const { active } = world.state(Jobs);
  return active?.stage === 'fly' && LOADS.includes(active.about);
};

/** How many whole panes came with this load, between so many and so many. */
const came =
  (least: number, most: number) =>
  (world: World): boolean => {
    const n = world.state(Glass).came;
    return n >= least && n <= most;
  };
/** Panes that are still whole in the cabin. */
const held = (world: World): readonly Crate[] => {
  const you = playerCraft(world);
  return ((you && world.get(you.entity, Hold)?.crates) ?? []).filter((c) => c.kind === GLASS);
};
const aboard = (world: World): number => held(world).reduce((n, c) => n + Math.round(c.condition * HOLDS), 0);
const whole = (world: World): boolean => aboard(world) === ALL;
const craft =
  (is: (c: CraftData) => boolean) =>
  (world: World): boolean => {
    const you = playerCraft(world);
    return you !== undefined && is(you.craft);
  };
const aloft = craft((c) => !c.read.landed);
const near =
  (metres: number) =>
  (world: World): boolean => {
    const you = playerAt(world);
    const { x, z } = goalOf(world, TOWN);
    return you !== undefined && Math.hypot(x - you.x, z - you.z) < metres;
  };
/** For longer than this, in seconds, it has rattled back there. */
const shakes =
  (seconds: number) =>
  (world: World): boolean =>
    world.state(Glass).shakes > seconds;
/** So near to the field there is no way round it any more, metres. */
const ENDS = 280;
/** Between hovering and flying, where the rotor shudders. */
const between_ = craft((c) => c.read.speed > 5 && c.read.speed < 22);

type Broken = GameEvents['cargo:broken'];
const one = (world: World, e: Broken): boolean => e.kind === GLASS && mine(world, e);
const breaks = (n: number) => (world: World) => aboard(world) === n;
/** In the air, or on the way into it or out of it. After a crash nobody counts panes. */
const fine = craft((c) => !c.wrecked);

type In = GameEvents['glass:in'];
const window_ = (n: number) => (_: World, e: In) => e.window === n;
const byHer = (_: World, e: { readonly who: string }): boolean => e.who === HELPER;
const count = (_: World, e: { readonly count: number }): { count: number } => ({ count: e.count });
const here = (_: World, e: GameEvents['landmark:in']): boolean => e.id === TOWN;

/** First she looks out of her window, and then she counts the others. */
const seenFirst = (world: World): number => (world.state(Glass).look === null ? 0 : 9);

export const words: readonly ContentEntry[] = [
  remark('glass.call', {
    on: 'jobs:offered',
    who: ['tilda', 'dagny', 'tilda', 'dagny', 'tilda'],
    when: [about, nth(0)],
    once: true,
  }),
  remark('glass.call.second', {
    on: 'jobs:offered',
    who: ['tilda', 'dagny'],
    when: [about, nth(1)],
    once: true,
  }),
  remark('glass.call.last', {
    on: 'jobs:offered',
    who: ['dagny', 'tilda', 'dagny'],
    when: [about, nth(2)],
    once: true,
  }),
  remark('glass.call.still', { on: 'jobs:offered', who: 'dagny', when: [about, called] }),
  remark('glass.call.again', { on: 'jobs:offered', who: 'dagny', ways: 2, when: [about, called, lost] }),

  remark('glass.take', { on: 'jobs:accepted', who: 'dagny', when: [about], once: true }),
  remark('glass.take.again', { on: 'jobs:accepted', who: 'dagny', ways: 2, when: [about] }),
  // It takes her a while to say that, so she begins while two of them are still on the cart.
  remark('glass.loaded', {
    on: 'cargo:loaded',
    who: 'dagny',
    when: [mine, (world) => held(world).length === CRATES / 2],
    once: true,
  }),
  remark('glass.loaded.again', {
    on: 'jobs:stage',
    who: 'dagny',
    ways: 2,
    when: [about, (_, e) => e.before === 'load' && e.stage === 'fly', said('glass.loaded', 90)],
  }),

  remark('glass.up', { on: 'flight:liftoff', who: 'dagny', when: [flying, whole], once: true }),

  // She hears it over the radio as well as you do.
  remark('glass.rattle', { on: 'watch', who: 'dagny', when: [flying, aloft, shakes(0.9)], once: true }),
  remark('glass.shudder', {
    on: 'watch',
    who: 'dagny',
    ways: 3,
    when: [flying, aloft, between_, shakes(3.2), said('glass.rattle', 6), (world) => !near(ENDS)(world)],
    urgency: 'chat',
    every: 26,
  }),
  remark('glass.fast', {
    on: 'watch',
    who: 'dagny',
    when: [flying, aloft, shakes(2), craft((c) => c.read.speed > 56)],
    urgency: 'chat',
    every: 60,
  }),
  remark('glass.red', {
    on: 'watch',
    who: 'dagny',
    when: [flying, aloft, shakes(1.5), craft((c) => c.read.torque > 1.02)],
    urgency: 'chat',
    every: 60,
  }),
  remark('glass.broken.first', {
    on: 'cargo:broken',
    who: 'dagny',
    when: [one, fine, flying, unsaid('glass.broken.first')],
    once: true,
    after: 0.6,
  }),
  remark('glass.broken', {
    on: 'cargo:broken',
    who: 'dagny',
    ways: 6,
    when: [one, fine, flying],
    urgency: 'chat',
    every: 14,
    after: 0.6,
  }),
  remark('glass.half', {
    on: 'cargo:broken',
    who: 'dagny',
    when: [one, fine, flying, breaks(ALL / 2)],
    once: perJob,
    after: 0.6,
  }),
  remark('glass.calm', {
    on: 'watch',
    who: 'dagny',
    ways: 3,
    when: [
      flying,
      whole,
      (world) => world.state(Glass).shakes === 0,
      craft((c) => c.read.airborneFor > 40 && c.read.speed > 25),
    ],
    once: perJob,
    urgency: 'chat',
  }),
  // Before Tilda says that she can hear you.
  remark('glass.near', {
    on: 'watch',
    who: 'dagny',
    ways: 3,
    when: [flying, near(1350), craft((c) => c.read.speed > 20), (world) => aboard(world) > 0],
    once: perJob,
    topic: 'slow down',
  }),
  remark('glass.down', {
    on: 'flight:touchdown',
    who: 'dagny',
    when: [mine, flying, near(40), whole, (_, e) => e.aloft >= 8 && e.grade !== 'hard'],
    once: true,
    after: 1.2,
  }),

  remark('glass.thanks.all', {
    on: 'jobs:paid',
    who: 'tilda',
    ways: 2,
    when: [paid, came(ALL, ALL)],
    after: seenFirst,
  }),
  remark('glass.thanks.most', {
    on: 'jobs:paid',
    who: 'tilda',
    ways: 3,
    when: [paid, came(14, ALL - 1)],
    after: seenFirst,
    params: (world) => ({ n: world.state(Glass).came }),
  }),
  remark('glass.thanks.some', {
    on: 'jobs:paid',
    who: 'tilda',
    ways: 2,
    when: [paid, came(1, 13)],
    after: seenFirst,
    params: (world) => ({ n: world.state(Glass).came }),
  }),
  remark('glass.thanks.none', { on: 'jobs:paid', who: ['tilda', 'dagny'], when: [paid, came(0, 0)] }),

  // The first one is hers.
  remark('glass.one', { on: 'glass:in', who: 'tilda', when: [calls, window_(0)], once: true, after: 1 }),
  remark('glass.seen', { on: 'glass:looks', who: 'tilda', when: [calls], once: true, after: 1 }),
  remark('glass.carries', { on: 'glass:in', who: 'tilda', when: [calls, window_(2)], once: true, after: 2 }),
  remark('glass.nails', {
    on: 'glass:bare',
    who: 'tilda',
    when: [calls, byHer, (_, e) => e.window === 5],
    once: true,
    after: 2,
  }),
  remark('glass.cut', { on: 'glass:in', who: 'tilda', when: [calls, window_(6)], once: true, after: 2 }),
  remark('glass.putty', {
    on: 'glass:sealed',
    who: 'tilda',
    when: [calls, byHer, (_, e) => e.window === 7],
    once: true,
    after: 2,
  }),
  remark('glass.hedda', { on: 'glass:in', who: 'tilda', when: [calls, window_(10)], once: true, after: 2 }),
  remark('glass.oleg', { on: 'glass:in', who: 'tilda', when: [calls, window_(15)], once: true, after: 2 }),
  remark('glass.boards', {
    on: 'glass:bare',
    who: 'tilda',
    when: [calls, (_, e) => e.window === 18],
    once: true,
    after: 2,
  }),
  remark('glass.yara', { on: 'glass:in', who: 'tilda', when: [calls, window_(21)], once: true, after: 2 }),
  remark('glass.far', { on: 'glass:in', who: 'tilda', when: [calls, window_(33)], once: true, after: 2 }),
  remark('glass.all', {
    on: 'glass:all',
    who: 'tilda',
    when: [calls, (_, e) => e.count <= ALL],
    params: count,
    once: true,
    after: 14,
  }),
  remark('glass.all.again', {
    on: 'glass:all',
    who: 'tilda',
    when: [calls, unsaid('glass.all.again')],
    params: count,
    once: true,
    after: 14,
  }),
  remark('glass.done', {
    on: 'glass:all',
    who: ['tilda', 'dagny', 'tilda'],
    when: [calls, unsaid('glass.done'), (world) => lastOne(world)],
    params: count,
    once: true,
    after: 14,
  }),

  // From then on somebody sits at a window there.
  remark('glass.sees', {
    on: 'landmark:in',
    who: 'tilda',
    ways: 6,
    when: [
      here,
      calls,
      (world) => world.state(Glass).desk !== null && !isDark(world) && !blind(world, TOWN),
      (world) => world.state(Jobs).active?.to === TOWN,
    ],
    once: perJob,
  }),
];

/** There is none left to come. */
const lastOne = (world: World): boolean => {
  const { done } = world.state(Jobs);
  return world.state(Glass).glass >= WINDOWS || done.some((d) => d.about === LOADS.at(-1));
};
