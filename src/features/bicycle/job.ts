import { clamp01, vec3, type World } from '#kernel/index.ts';
import { reached } from '#features/casper/api.ts';
import { between } from '#features/clock/api.ts';
import { standing } from '#features/factions/api.ts';
import { HAULS } from '#features/haul/api.ts';
import {
  finished,
  GIVEN,
  hoursSince,
  type Job,
  type JobType,
  type NewJob,
  type Objective,
} from '#features/jobs/api.ts';
import { COPING, ROAD } from '#features/narrows/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { engage, findPerson, letGo } from '#features/people/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Bicycle, BICYCLE } from './api.ts';
import { build, BY, HE, mark, perched, SHE, stopWork, strapped, TOWN } from './work.ts';

/** Money, before anybody trusts you. */
const [PAY, BONUS] = [180, 60];
/** Early enough that she can still see what she gets. */
const HOURS = between(7.3, 15.4);
/** Hours after he has come home before he has found enough parts. */
const SETTLES = 20;
/** Nobody leans a helicopter on a wall in more wind than this, m/s. */
const STILL = 10;
/** Which way it has to stand, and what it rests on. */
export const PERCH = { ...mark, y: COPING.y, perch: -1 } as const;

const free = (world: World, who: string): boolean => {
  const p = findPerson(world, who);
  return p !== undefined && !p.aboard && (p.busy === null || p.busy === BY);
};
const calm = (world: World): boolean => {
  const { x, y, z } = windAt(vec3(), world, { ...mark, y: ROAD + 2 });
  return Math.hypot(x, y, z) < STILL;
};
const open = (world: World): boolean =>
  !finished(BICYCLE)(world) &&
  reached('home')(world) &&
  onNet(TOWN)(world) &&
  HOURS(world) &&
  hoursSince(world, 'casper.home') > SETTLES &&
  free(world, HE) &&
  free(world, SHE);

const stageOf = (world: World): string => {
  const s = world.state(Bicycle);
  if (s.at === 'down') return GIVEN;
  if (s.at === 'over' || (strapped(s) && (perched(world) || s.undone >= 1))) return 'hold';
  return strapped(s) ? 'fly' : 'fetch';
};
const landing = (world: World, text: string, id: string): Objective => {
  const { name, x, z } = world.define(PLACES, id);
  return { text, params: { place: name }, target: { x, z, land: true } };
};

export const bicycleJob: JobType = {
  make(world): NewJob | undefined {
    if (!open(world) || !calm(world)) return undefined;
    const pay = Math.round((PAY * (1 + 0.25 * Math.max(0, standing(world, TOWN)))) / 5) * 5;
    return {
      about: BICYCLE,
      client: TOWN,
      asks: 'casper.name',
      title: 'bicycle.title',
      brief: 'bicycle.brief',
      params: { place: world.define(PLACES, TOWN).name, pay },
      to: TOWN,
      pay,
      bonus: BONUS,
      facts: [
        { label: 'haul.fact.load', lines: [{ text: 'bicycle.fact.load' }] },
        { label: 'haul.fact.to', lines: [{ text: 'narrows.bridge' }] },
        { label: 'haul.fact.risk', lines: [{ text: 'bicycle.fact.risk' }] },
      ],
      stage: strapped(world.state(Bicycle)) ? 'fly' : 'fetch',
      data: {},
    };
  },
  // Flour goes to Sorrel every other day. This only once, and only when it is calm.
  presses: (world, but) =>
    (but === null || (but.type === 'haul' && world.content(HAULS).get(but.about)?.urgent !== true)) &&
    open(world) &&
    calm(world),
  stands: (world) => HOURS(world),

  prepare(world) {
    const s = world.state(Bicycle);
    if (!s.stood && s.at !== 'aboard') build(world);
  },
  begin(world) {
    const s = world.state(Bicycle);
    const since = world.time;
    if (s.broken || (s.at !== 'aboard' && !s.stood)) build(world);
    Object.assign(s, { goes: 0, undone: 0 });
    s.rest = { side: 0, since, told: 0 };
    s.his = { does: s.at === 'aboard' ? 'returns' : 'waits', since };
    s.hers = { does: 'waits', since };
    if (s.at !== 'aboard') engage(world, HE, BY);
  },

  step(world, job: Job) {
    const s = world.state(Bicycle);
    if (job.stage === GIVEN) {
      const you = playerAt(world);
      return you?.craft.read.landed && you.place === HOME ? 'done' : undefined;
    }
    if (s.broken) return 'failed';
    job.stage = stageOf(world);
    return undefined;
  },

  objective(world, job) {
    const s = world.state(Bicycle);
    const you = playerAt(world);
    switch (job.stage) {
      case GIVEN:
        return landing(world, 'bicycle.goal.home', HOME);
      case 'hold':
        return {
          text: s.at === 'over' ? 'bicycle.goal.over' : 'bicycle.goal.hold',
          target: PERCH,
          progress: s.undone,
        };
      case 'fly':
        return { text: you?.craft.read.landed ? 'bicycle.goal.fly' : 'bicycle.goal.perch', target: PERCH };
      default: {
        if (you?.place !== TOWN || !you.craft.read.landed) return landing(world, 'bicycle.goal.fetch', TOWN);
        const { does, since } = s.his;
        if (does === 'straps')
          return { text: 'bicycle.goal.straps', progress: clamp01((world.time - since) / 5.5) };
        return { text: 'bicycle.goal.wheels' };
      }
    }
  },

  slip(world, job) {
    const once = world.state(Bicycle).goes <= 1;
    return [
      { text: 'bicycle.slip.fee', amount: job.pay },
      ...(once ? [{ text: 'bicycle.slip.once', amount: job.bonus }] : []),
    ];
  },
  end(world) {
    stopWork(world);
    if (world.state(Bicycle).hers.does === 'done') letGo(world, SHE, BY);
  },
};
