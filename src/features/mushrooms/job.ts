import type { World } from '#kernel/index.ts';
import { dayOf, hourOf, isDark } from '#features/clock/api.ts';
import { standing } from '#features/factions/api.ts';
import { GIVEN, type JobType, type NewJob, type Objective } from '#features/jobs/api.ts';
import { board, findPerson, halt, leave, seated } from '#features/people/api.ts';
import { PLACES, playerAt, standAt, type Place } from '#features/places/api.ts';
import { Mushrooms, SEARCH, SHE, type Outing } from './api.ts';
import { BASKET, gap, HEARD, listens, TOWN } from './outing.ts';
import { circleOf } from './where.ts';

/** Money for an old woman brought home, for doing it in the dark, and for mushrooms that are still mushrooms. */
const [PAY, NIGHT, WHOLE] = [140, 45, 40];
/** Somebody misses her from then on, and after that hour somebody goes up on foot. */
const MISSED = 16.4;
const LATE = 18;
/** You said yes before, and something came between. She is still up there. */
const WAITS = 18.9;
/** She walks so far to a helicopter, and turns back when it is gone, metres. */
const WALKS = 95;
const GONE = 115;

const out = (world: World): Outing | null => world.state(Mushrooms).out;
const missed = (world: World, until: number): boolean => {
  const o = out(world);
  const hour = hourOf(world);
  return o !== null && !o.walks && dayOf(world) === o.day && hour >= MISSED && hour < until;
};
const town = (world: World): Place => world.define(PLACES, TOWN);
const whole = (data: NewJob['data']): number => (typeof data.whole === 'number' ? data.whole : 0);

export const searchJob: JobType = {
  make(world) {
    if (!missed(world, LATE)) return undefined;
    const pay = Math.round((PAY * (1 + 0.25 * Math.max(0, standing(world, TOWN)))) / 5) * 5;
    return {
      about: SEARCH,
      client: TOWN,
      asks: 'sorrel.hedda.name',
      title: 'mushrooms.title',
      brief: 'mushrooms.brief',
      params: {},
      to: TOWN,
      pay,
      bonus: WHOLE,
      facts: [
        { label: 'haul.fact.aboard', lines: [{ text: 'mushrooms.fact.her' }] },
        { label: 'haul.fact.from', lines: [{ text: 'mushrooms.fact.from' }] },
        { label: 'haul.fact.to', lines: [{ text: town(world).name }] },
        { label: 'haul.fact.risk', lines: [{ text: 'mushrooms.fact.risk' }] },
      ],
      stage: 'look',
      data: {},
    };
  },
  presses: (world) =>
    missed(world, LATE) ? [{ about: SEARCH, hours: Math.max(0, LATE - hourOf(world)) }] : [],
  stands: (world) => missed(world, WAITS),

  step(world, job) {
    if (job.stage === GIVEN) return 'done';
    const s = world.state(Mushrooms);
    const you = playerAt(world);
    const p = findPerson(world, SHE);
    if (!s.out || !p || p.busy !== SEARCH) return 'failed';
    if (!you) return undefined;
    const { landed } = you.craft.read;
    switch (job.stage) {
      case 'look':
        if (s.out.found) job.stage = 'land';
        // At midnight she is sitting by Oleg's lantern.
        else if (dayOf(world) > s.out.day) return 'failed';
        return undefined;
      case 'land':
        if (!landed || gap(you, p) > WALKS) return undefined;
        Object.assign(p, { tool: null, hammer: null, beacon: false, shows: false, holds: { ...BASKET } });
        board(p, you.entity);
        job.stage = 'board';
        return undefined;
      case 'board':
        if (seated(p, you.entity)) job.stage = 'fly';
        else if (!p.aboard && (!landed || gap(you, p) > GONE)) {
          p.order = null;
          halt(p);
          job.stage = 'land';
        }
        return undefined;
      case 'fly': {
        if (!landed || you.place !== TOWN) return undefined;
        const at = town(world);
        const spot = at.spots?.['stall-front'];
        leave(p, spot && standAt(at, spot));
        job.stage = 'out';
        return undefined;
      }
      default:
        if (p.aboard) {
          if (landed) return undefined;
          p.order = null;
          job.stage = 'fly';
          return undefined;
        }
        job.data.whole = p.holds?.condition ?? 0;
        s.back = { since: world.time, hugs: s.trips === 0 };
        s.trips++;
        s.out = null;
        world.emit('mushrooms:back', { whole: whole(job.data) });
        job.stage = GIVEN;
        return undefined;
    }
  },

  objective(world, job): Objective | undefined {
    const o = out(world);
    const you = playerAt(world);
    const who = 'mushrooms.her.name';
    if (!you || !o) return { text: 'haul.goal.given' };
    if (job.stage === 'look') {
      const { x, z, r } = circleOf(o);
      const target = { x, z, ...(r > 0 && { about: r }) };
      const text = (): string => {
        if (listens(world) && gap(you, target) < HEARD) return 'mushrooms.goal.listen';
        if (gap(you, target) > r + 60) return 'mushrooms.goal.go';
        return isDark(world) ? 'mushrooms.goal.lamp' : 'mushrooms.goal.look';
      };
      return { text: text(), target };
    }
    if (job.stage === 'land') {
      const { x, z } = o.nook.field;
      return { text: 'mushrooms.goal.land', target: { x, z, land: true } };
    }
    if (job.stage === 'board') return { text: 'haul.goal.board', params: { who } };
    if (job.stage === 'out') return { text: 'haul.goal.out', params: { who } };
    const { x, z, name } = town(world);
    return { text: 'haul.goal.land', params: { place: name }, target: { x, z, land: true } };
  },

  slip(world, job) {
    const left = whole(job.data);
    return [
      { text: 'mushrooms.slip.her', amount: job.pay },
      ...(isDark(world) ? [{ text: 'haul.slip.night', amount: NIGHT }] : []),
      left >= 0.9
        ? { text: 'mushrooms.slip.whole', amount: job.bonus }
        : left >= 0.5
          ? { text: 'mushrooms.slip.some', amount: Math.round((job.bonus * left) / 10) * 5 }
          : { text: 'mushrooms.slip.soup', amount: 0 },
    ];
  },
};
