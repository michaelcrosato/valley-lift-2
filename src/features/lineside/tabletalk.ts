import { wrapAngle, type ContentEntry, type GameEvents, type World } from '#kernel/index.ts';
import { mine } from '#features/flight/api.ts';
import { Jobs, perJob, workingOn, type Job } from '#features/jobs/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { Lineside, type Does } from './api.ts';
import { vigour } from './steps.ts';
import { marshal, SUPPER } from './supper.ts';
import { HE } from './work.ts';

const about = (_: World, e: { readonly job: Job }): boolean => e.job.about === SUPPER;
const under = workingOn(SUPPER);
const flying = workingOn(SUPPER, 'fly');
/** How many suppers he has been brought. */
const suppers = (world: World): number =>
  world.state(Jobs).done.reduce((n, d) => n + Number(d.about === SUPPER), 0);
const after =
  (from: number, to = from) =>
  (world: World): boolean => {
    const n = suppers(world);
    return n >= from && n <= to;
  };
const spoons =
  (from: number, to = Infinity) =>
  (_: World, e: { readonly spoons: number }): boolean =>
    e.spoons >= from && e.spoons <= to;
/** He has counted so many this evening. */
const got =
  (from: number, to = Infinity) =>
  (world: World): boolean => {
    const { fed } = world.state(Lineside);
    return fed !== null && fed.spoons >= from && fed.spoons <= to;
  };
const n = (world: World): { n: number } => ({ n: world.state(Lineside).fed?.spoons ?? 0 });
const he =
  (...what: readonly Does[]) =>
  (world: World): boolean =>
    what.includes(world.state(Lineside).does);
/** So close to him, metres, in the air or not. */
const near =
  (metres: number) =>
  (world: World): boolean => {
    const p = findPerson(world, HE);
    const you = playerAt(world);
    return p !== undefined && you !== undefined && Math.hypot(p.x - you.x, p.z - you.z) < metres;
  };
/** He stands before the wire and holds the light up. */
const shows = (world: World): boolean => {
  const p = findPerson(world, HE);
  const at = marshal(world, world.state(Lineside));
  return p !== undefined && Math.hypot(p.x - at.x, p.z - at.z) < 1.5;
};
/** You hover beside him and look the other way, and so you see neither him nor the wire. */
const turned = (world: World): boolean => {
  const p = findPerson(world, HE);
  const you = playerAt(world);
  if (!p || !you) return false;
  const { heading, height, speed } = you.craft.read;
  const away = Math.abs(wrapAngle(Math.atan2(p.x - you.x, you.z - p.z) - heading));
  return away > 2 && height < 25 && speed < 7;
};
/** He has been brought something the evening before. */
const wasFed = (world: World): boolean => vigour(world, world.state(Lineside)) > 1.08;
/** For so many seconds. */
const eating =
  (seconds: number) =>
  (world: World): boolean => {
    const { does, eats, since } = world.state(Lineside);
    return eats !== null && does === 'rests' && world.time - since > seconds;
  };
/** The pot stands in the cabin. */
const packed = (_: World, e: GameEvents['jobs:stage']): boolean => e.before === 'load' && e.stage === 'fly';
const sure = (): boolean => true;

/** About soup, and who made too much of it, and why. Nobody here would admit to caring. */
export const tabletalk: readonly ContentEntry[] = [
  // The first night he sleeps in a wood, and nobody can get to him.
  remark('lineside.supper.beans', {
    on: 'watch',
    who: [HE, 'dagny', HE],
    when: [
      he('rests'),
      (world) => {
        const { camp, pitched } = world.state(Lineside);
        return pitched && camp !== null && camp.land === null;
      },
      said('lineside.camp', 14),
    ],
    once: true,
    urgency: 'chat',
  }),

  remark('lineside.supper.offer', {
    on: 'jobs:offered',
    who: ['tilda', 'dagny', 'tilda'],
    when: [about, after(0)],
    once: true,
  }),
  remark('lineside.supper.offer.second', {
    on: 'jobs:offered',
    who: 'dagny',
    when: [about, said('lineside.supper.offer')],
  }),
  ...([1, 2, 3] as const).map((k) =>
    remark(`lineside.supper.more.${k}`, { on: 'jobs:offered', who: 'dagny', when: [about, after(k), sure] }),
  ),
  remark('lineside.supper.often', {
    on: 'jobs:offered',
    who: 'dagny',
    ways: 3,
    when: [about, after(4, Infinity), sure],
  }),
  remark('lineside.supper.take', { on: 'jobs:accepted', who: 'dagny', when: [about], once: true }),
  remark('lineside.supper.take.again', {
    on: 'jobs:accepted',
    who: 'dagny',
    ways: 5,
    when: [about, said('lineside.supper.take')],
  }),
  remark('lineside.supper.loaded', {
    on: 'jobs:stage',
    who: 'dagny',
    when: [about, packed, sure],
    once: true,
  }),
  remark('lineside.supper.loaded.again', {
    on: 'jobs:stage',
    who: 'dagny',
    ways: 5,
    when: [about, packed, sure, said('lineside.supper.loaded')],
    once: perJob,
  }),
  remark('lineside.supper.up', {
    on: 'flight:liftoff',
    who: 'dagny',
    when: [mine, flying, sure],
    once: true,
  }),

  remark('lineside.supper.spilt', {
    on: 'cargo:spilt',
    who: 'dagny',
    when: [mine, under, (_, e) => e.lost > 0.004],
    once: true,
  }),
  remark('lineside.supper.spilt.again', {
    on: 'cargo:spilt',
    who: 'dagny',
    ways: 3,
    when: [mine, under, said('lineside.supper.spilt', 9), (_, e) => e.lost > 0.02],
    once: perJob,
  }),

  remark('lineside.supper.stands', {
    on: 'watch',
    who: HE,
    when: [flying, he('signals'), shows],
    once: true,
    after: 1,
  }),
  remark('lineside.supper.lantern', {
    on: 'watch',
    who: HE,
    when: [flying, he('signals'), near(330), said('lineside.supper.stands', 8)],
    once: true,
  }),
  remark('lineside.supper.lantern.again', {
    on: 'watch',
    who: HE,
    ways: 3,
    when: [flying, he('signals'), near(330), said('lineside.supper.lantern', 400)],
    once: perJob,
  }),
  // Small talk, because it is not worth hearing any more once you have landed.
  remark('lineside.supper.tail', {
    on: 'watch',
    who: HE,
    ways: 2,
    when: [flying, he('signals'), shows, near(45), turned, said('lineside.supper.stands', 6)],
    once: perJob,
    urgency: 'chat',
  }),

  remark('lineside.supper.counted', {
    on: 'lineside:supper',
    who: HE,
    ways: 3,
    when: [spoons(36)],
    params: n,
  }),
  remark('lineside.supper.some', {
    on: 'lineside:supper',
    who: HE,
    when: [spoons(26, 35)],
    params: (_, e) => ({ n: e.spoons, m: 40 - e.spoons }),
  }),
  remark('lineside.supper.half', { on: 'lineside:supper', who: HE, when: [spoons(12, 25)], params: n }),
  remark('lineside.supper.few', { on: 'lineside:supper', who: HE, when: [spoons(1, 11)], params: n }),
  remark('lineside.supper.none', { on: 'lineside:supper', who: HE, when: [spoons(0, 0)] }),
  remark('lineside.supper.paid', {
    on: 'jobs:paid',
    who: 'dagny',
    when: [(_, e) => e.slip.job.about === SUPPER, got(30), sure, sure],
    once: true,
    params: n,
    after: 1,
  }),
  remark('lineside.supper.paid.again', {
    on: 'jobs:paid',
    who: 'dagny',
    ways: 5,
    when: [(_, e) => e.slip.job.about === SUPPER, got(30), sure, sure, said('lineside.supper.paid')],
    params: n,
    after: 1,
  }),
  remark('lineside.supper.paid.poor', {
    on: 'jobs:paid',
    who: 'dagny',
    when: [(_, e) => e.slip.job.about === SUPPER, got(0, 29), sure, sure],
    params: n,
    after: 1,
  }),
  remark('lineside.supper.leaves', {
    on: 'watch',
    who: HE,
    when: [he('carries', 'serves', 'settles', 'rests'), near(60)],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.supper.eats', {
    on: 'watch',
    who: [HE, 'dagny'],
    when: [eating(12), got(20)],
    once: true,
    urgency: 'chat',
  }),

  remark('lineside.supper.ate', {
    on: 'lineside:eaten',
    who: ['tilda', HE, 'tilda'],
    when: [spoons(1)],
    once: true,
    after: 5,
    urgency: 'chat',
  }),
  remark('lineside.supper.ate.again', {
    on: 'lineside:eaten',
    who: HE,
    ways: 3,
    when: [spoons(12), said('lineside.supper.ate', 300)],
    urgency: 'chat',
  }),
  remark('lineside.supper.dropped', {
    on: 'jobs:failed',
    who: ['dagny', HE],
    when: [about, (_, { why }: GameEvents['jobs:failed']) => why === 'dropped', sure],
  }),

  // The day after.
  remark('lineside.supper.pliers', {
    on: 'watch',
    who: [HE, 'dagny'],
    when: [he('takes', 'fetches'), wasFed],
    once: true,
    urgency: 'chat',
  }),
  remark('lineside.supper.quicker', {
    on: 'lineside:pole',
    who: HE,
    when: [wasFed, () => true, said('lineside.supper.pliers', 60)],
    once: true,
    urgency: 'chat',
  }),
];
