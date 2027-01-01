import type { World } from '#kernel/index.ts';
import { RUNA } from '#features/arnica/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { findPerson } from '#features/people/api.ts';
import { GIVEN, type Job, type JobType, type Objective } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { hanging, HOVERS, rigging } from '#features/rig/api.ts';
import { cowOf, Cows, DOWN, Temper, type Who } from './api.ts';
import { canBe, due, fetch, hang, HOURS, LATE, nextOne } from './alp.ts';
import { COMMON, far, inStall, onCommon, post } from './places.ts';
import { loose, slinged } from './sling.ts';

/** Money for a cow on her feet, for each litre that is still in her, and for a spot inside the fence. */
const [EACH, LITRE, FENCE] = [230, 5, 40];
/** So long she has to stand somewhere else before she is lost there, seconds. */
const SETTLES = 4;
/** From so near one sees Runa and her pole, metres. */
const SEES = 260;

const litres = ({ data }: Job): number => (typeof data.milk === 'number' ? data.milk : 0);
const ready = (world: World): boolean =>
  due(world) && HOURS.some((h) => h(world)) && findPerson(world, RUNA) !== undefined && canBe(world);

/** You are down where one can put money on a table. On the common they want to see her walk off first. */
const counted = (world: World): boolean => {
  const you = playerAt(world);
  if (!you?.craft.read.landed) return false;
  return you.place !== undefined || (far(you, COMMON) < 60 && world.state(Cows).sling === null);
};

export const cowJob: JobType = {
  make(world) {
    const who = ready(world) ? nextOne(world) : undefined;
    if (!who) return undefined;
    const { name, kg } = cowOf(who);
    return {
      about: DOWN,
      client: 'sorrel',
      asks: 'arnica.runa.name',
      title: 'cows.title',
      brief: `cows.brief.${who}`,
      params: { cow: name },
      to: 'cows-common',
      pay: EACH,
      bonus: FENCE,
      terms: { text: 'cows.terms', params: { litre: LITRE, fence: FENCE } },
      facts: [
        { label: 'haul.fact.load', lines: [{ text: 'cows.fact.load', params: { cow: name, kg } }] },
        { label: 'haul.fact.to', lines: [{ text: 'cows.common' }] },
        { label: 'haul.fact.risk', lines: [{ text: `cows.risk.${who}`, params: { cow: name } }] },
      ],
      stage: 'hook',
      data: { who },
    };
  },
  stands: (world) => LATE.some((h) => h(world)),

  prepare: fetch,
  step(world, job) {
    if (job.stage === GIVEN) return counted(world) ? 'done' : undefined;
    const { hand, last } = world.state(Cows);
    if (hand && last) {
      Object.assign(job.data, { milk: last.milk, inside: last.inside });
      job.stage = GIVEN;
      return undefined;
    }
    const one = slinged(world);
    if (!one) return 'failed';
    if (one.slung.craft !== null && one.slung.craft === playerCraft(world)?.entity) job.stage = 'fly';
    if (!loose(one)) return undefined;
    if (inStall(world, one.body.p)) job.stage = 'hook';
    else if (one.slung.stood > SETTLES && !onCommon(world, one.body.p)) return 'failed';
    return undefined;
  },

  objective(world, job): Objective | undefined {
    const one = slinged(world);
    const you = playerAt(world);
    const cow = cowOf(job.data.who as Who).name;
    if (!you) return undefined;
    if (job.stage === GIVEN || !one) {
      const { name, x, z } = world.define(PLACES, HOME);
      return { text: 'cows.goal.home', params: { place: name }, target: { x, z, land: true } };
    }
    if (job.stage === 'hook') {
      const at = post(world);
      const { x, z } = at;
      const task = rigging(world, one.entity);
      const on = task ? hanging(task) : 0;
      return {
        text: far(you, at) < SEES ? 'cows.goal.hover' : 'cows.goal.up',
        params: { who: 'arnica.runa.name', cow },
        target: { x, z, hover: HOVERS },
        ...(on > 0 && { progress: on }),
      };
    }
    const { x, z } = COMMON;
    const t = world.get(one.entity, Temper);
    const text = (): string => {
      if (!one.slung.up && onCommon(world, one.body.p)) return 'cows.goal.let';
      if (t?.mood === 'kicks') return 'cows.goal.kicks';
      return t?.mood === 'uneasy' && t.over ? `cows.goal.${t.over}` : 'cows.goal.fly';
    };
    return { text: text(), params: { cow }, target: { x, z, set: true } };
  },

  slip(_, job) {
    const milk = litres(job);
    return [
      { text: 'cows.slip.down', params: { cow: cowOf(job.data.who as Who).name }, amount: job.pay },
      { text: 'cows.slip.milk', params: { n: milk, litre: LITRE }, amount: milk * LITRE },
      ...(job.data.inside === true ? [{ text: 'cows.slip.fence', amount: job.bonus }] : []),
    ];
  },
  end(world) {
    hang(world, false);
  },
};
