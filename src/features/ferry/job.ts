import type { World } from '#kernel/index.ts';
import { between, dayOf, hoursTo } from '#features/clock/api.ts';
import { remember, standing } from '#features/factions/api.ts';
import {
  finished,
  GIVEN,
  type Job,
  type JobType,
  type Objective,
  type SlipLine,
} from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { HOVERS, TAKES } from '#features/rig/api.ts';
import { BOAT, Ferry, type FerryData } from './api.ts';
import { boatOf, type Boat } from './boat.ts';
import { BY, LUKA, OLEG, unseen } from './crew.ts';
import { ringAt } from './oleg.ts';
import { offing, STONES } from './water.ts';
import { begin, stop } from './work.ts';

export const TOWN = 'sorrel';
/** Money, before anybody trusts you, and what it is worth if she comes up the river dry. */
const [PAY, DRY] = [320, 60];
/** What lies in her from the rain, and a wave or two, in buckets. */
const BUCKETS = 42;
/** When the bread is out, and early enough to be done by the time people look at each other's smoke. */
const [EARLY, LATE] = [8.3, 14.6];
const HOURS = between(EARLY, LATE);

const free = (world: World, who: string): boolean => {
  const p = findPerson(world, who);
  return p !== undefined && p.aboard === null && (p.busy === null || p.busy === BY);
};
/** His brother has been able to hear it for a night. */
export const due = (world: World): boolean => {
  const { heard, up } = world.state(Ferry);
  return (
    up === null && !finished(BOAT)(world) && heard !== null && dayOf(world) > heard && onNet(TOWN)(world)
  );
};
/** Nobody is out there any more from the last time. */
const ready = (world: World): boolean => {
  const b = boatOf(world);
  const p = findPerson(world, OLEG);
  return b !== undefined && p?.busy !== BY && unseen(world, b.body.p, STONES);
};
const open = (world: World): boolean =>
  due(world) && HOURS(world) && free(world, OLEG) && free(world, LUKA) && ready(world);

const stageOf = (s: FerryData, b: Boat, aboard: boolean): string => {
  if (s.up !== null) return GIVEN;
  const { does } = s.his;
  if (does === 'waits') return 'fetch';
  if (does === 'rides') return aboard ? 'bar' : 'fetch';
  if (does === 'leaves' || does === 'goes' || does === 'climbs') return 'climb';
  if (does === 'holds') return 'let';
  if (b.slung.craft === null && does !== 'hauls') return 'hook';
  return s.ends.teasel === null ? 'tow' : 'cross';
};

const landAt = (text: string, x: number, z: number, params?: Objective['params']): Objective => ({
  text,
  ...(params && { params }),
  target: { x, z, land: true },
});
const who = { who: `${OLEG}.name` };

export const ferryJob: JobType = {
  make(world) {
    if (!open(world)) return undefined;
    const pay = Math.round((PAY * (1 + 0.25 * Math.max(0, standing(world, TOWN)))) / 5) * 5;
    return {
      about: BOAT,
      client: TOWN,
      asks: `${OLEG}.name`,
      title: 'ferry.title',
      brief: 'ferry.brief',
      params: { pay },
      to: 'ferry-stones',
      pay,
      bonus: DRY,
      facts: [
        { label: 'haul.fact.load', lines: [{ text: 'ferry.fact.boat', params: { kg: 2050 } }] },
        { label: 'haul.fact.aboard', lines: [{ text: 'ferry.fact.oleg' }] },
        { label: 'haul.fact.to', lines: [{ text: 'ferry.fact.to' }] },
        { label: 'haul.fact.risk', lines: [{ text: 'ferry.fact.risk' }] },
      ],
      stage: 'fetch',
      data: {},
    };
  },
  presses: (world) => (open(world) ? [{ about: BOAT, hours: hoursTo(world, LATE) }] : []),
  stands: (world) => HOURS(world),
  begin,

  step(world, job) {
    if (job.stage === GIVEN) return back(world) ? 'done' : undefined;
    const b = boatOf(world);
    if (!b) return 'failed';
    const before = job.stage;
    job.stage = stageOf(world.state(Ferry), b, findPerson(world, OLEG)?.aboard !== null);
    if (job.stage === GIVEN && before !== GIVEN) remember(world, TOWN, 'ferry.deed.up', 0.12);
    return undefined;
  },

  objective(world, job) {
    const s = world.state(Ferry);
    const b = boatOf(world);
    const you = playerAt(world);
    if (!b || !you) return undefined;
    switch (job.stage) {
      case 'fetch': {
        const { name, x, z } = world.define(PLACES, TOWN);
        return you.place === TOWN && you.craft.read.landed
          ? { text: 'ferry.goal.board', params: who }
          : landAt('ferry.goal.fetch', x, z, { ...who, place: name });
      }
      case 'bar':
        return s.short > 0
          ? landAt('ferry.goal.short', STONES.by.x, STONES.by.z, { m: Math.max(1, Math.round(s.short)) })
          : landAt('ferry.goal.bar', STONES.by.x, STONES.by.z);
      case 'climb':
        return { text: 'ferry.goal.climb', params: who };
      case 'hook': {
        const { x, y, z } = ringAt(b);
        return {
          text: 'ferry.goal.hook',
          params: who,
          target: { x, y, z, hover: HOVERS },
          ...(s.on > 0 && { progress: s.on / TAKES }),
        };
      }
      case 'tow':
        return s.thrown
          ? { text: 'ferry.goal.ties' }
          : {
              text: s.wet === 2 ? 'ferry.goal.full' : 'ferry.goal.tow',
              target: { ...offing('teasel'), set: true },
            };
      case 'cross':
        return s.his.does === 'throws' || s.his.does === 'hauls'
          ? { text: 'ferry.goal.hauls', params: who }
          : { text: 'ferry.goal.cross', target: { ...offing('sorrel'), set: true } };
      case 'let':
        return { text: 'ferry.goal.let' };
      default: {
        const { name, x, z } = world.define(PLACES, HOME);
        return landAt('ferry.goal.home', x, z, { place: name });
      }
    }
  },

  slip(world, job: Job) {
    const { buckets } = world.state(Ferry);
    const dry: SlipLine[] = buckets <= BUCKETS ? [{ text: 'ferry.slip.dry', amount: job.bonus }] : [];
    return [{ text: 'ferry.slip.fee', amount: job.pay }, ...dry];
  },
  end: stop,
};

/** You are down somewhere where one can put money on a table. */
const back = (world: World): boolean => {
  const you = playerAt(world);
  return you?.craft.read.landed === true && you.place !== undefined;
};
