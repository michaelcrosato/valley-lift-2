import type { Vec3, World } from '#kernel/index.ts';
import { between, dayOf, hoursTo } from '#features/clock/api.ts';
import { standing } from '#features/factions/api.ts';
import { Ground } from '#features/ground/api.ts';
import { HATS } from '#features/hay/api.ts';
import {
  finished,
  GIVEN,
  Jobs,
  type Job,
  type JobType,
  type Objective,
  type SlipLine,
} from '#features/jobs/api.ts';
import { bankAt, onRoad, ROAD } from '#features/narrows/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { engage, findPerson, indoors, seated, sendHome } from '#features/people/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { rigging } from '#features/rig/api.ts';
import { Wire, WIRE, type WireData } from './api.ts';
import {
  bankOf,
  besideDrum,
  drumOf,
  far,
  inCamp,
  inStock,
  loose,
  missing,
  restock,
  stands,
  type Drum,
} from './drum.ts';
import { BY, HE } from './people.ts';
import { STAYS, stopWork } from './work.ts';

const TOWN = 'sorrel';
/** What Sorrel needed first. */
export const PUMP = 'sorrel.pump';
/** Money, before anybody trusts you. */
const [PAY, BONUS] = [540, 90];
/** What a table is worth. */
const TABLE = 15;
/** When one can see the far side of the bridge from the near one, and early enough to be done with it by daylight. */
const [EARLY, LATE] = [8.4, 15.2];
const HOURS = between(EARLY, LATE);
/** Metres from which nobody sees who gets up and leaves. */
const UNSEEN = 500;
/** Seconds after it hangs there that Ylva waits for an answer. */
const ANSWERS = 17;

/** Where the drum has to come down on either side of the gap: beside whatever stands there, and well away from the edge. */
export const DOWN = { far: onRoad(-1.2, 31), hers: onRoad(-1.7, -30.4) } as const;

/** He is in the camp already, or could be there without anybody seeing how. */
const comes = (world: World): boolean => {
  const p = findPerson(world, HE);
  const you = playerAt(world);
  if (!p || !you || p.aboard || (p.busy !== null && p.busy !== BY)) return false;
  return inCamp(world, p) || far(you, p) > UNSEEN || indoors(world, p);
};
/** Sorrel has water, the hay is dry or has had its chance, and it is morning. */
export const due = (world: World): boolean => {
  const { pumped } = world.state(Wire);
  if (finished(WIRE)(world) || pumped === null || !onNet(TOWN)(world)) return false;
  return dayOf(world) > pumped + (finished(HATS)(world) ? 0 : 1);
};
const open = (world: World): boolean => due(world) && HOURS(world) && comes(world) && inStock(world);

/** Nobody can get at it any more, or it is in pieces. */
const spent = (world: World, s: WireData, d: Drum): boolean => {
  if (d.slung.condition <= 0) return true;
  if (!loose(d) || d.slung.stood < 1.5 || inCamp(world, d.body.p)) return false;
  const { x, y, z } = d.body.p;
  const p = findPerson(world, HE);
  const bank = bankOf(d);
  const there = p !== undefined && bankAt({ x: p.x, y: p.y ?? 0, z: p.z }) === 'far';
  if (bank === 'far') return !(p?.aboard ?? there);
  // Up there it is Ylva's, and she has no use for wire that is tied to nothing.
  if (bank === 'hers' || s.strung?.tied || !p?.aboard) return true;
  return world.use(Ground).kind(x, z, y) === 'water';
};

/** It stood on her side, too near to the edge, and has gone over it before she had the end of the wire in her hand. */
const slid = (s: WireData, d: Drum | undefined): boolean => {
  if (s.hers.does !== 'waits' && s.hers.does !== 'goes') return false;
  return !d || d.slung.condition <= 0 || (loose(d) && d.slung.stood > 1.5 && bankOf(d) !== 'hers');
};

const stageOf = (world: World, s: WireData, d: Drum, job: Job): string => {
  const you = playerAt(world);
  const p = findPerson(world, HE);
  const { does } = s.his;
  // Until it is at rest nobody can say on which side of the gap it has been let go.
  if (s.strung?.tied) return does === 'stays' && !loose(d) ? 'cross' : 'tie';
  if (does === 'goes' || does === 'takes' || does === 'brings' || does === 'ties') return 'tie';
  if (bankOf(d) === 'far' && (loose(d) || you?.craft.read.landed === true)) return 'land';
  const set = you !== undefined && d.slung.craft === you.entity && p !== undefined && seated(p, you.entity);
  return job.stage === 'load' && !set ? 'load' : 'fly';
};

/** You are down somewhere where one can put money on a table. */
const back = (world: World, s: WireData): boolean => {
  const you = playerAt(world);
  if (!you?.craft.read.landed || you.place === undefined) return false;
  if (s.hers.does !== 'done' && s.hers.does !== 'returns') return false;
  return s.clip !== null || world.time - s.hers.since > ANSWERS;
};

const landing = (world: World, text: string, params?: Objective['params']): Objective => {
  const at = besideDrum(world);
  return { text, ...(params && { params }), ...(at && { target: { ...at, land: true } }) };
};
const setting = (text: string, at: Readonly<Vec3>): Objective => ({
  text,
  target: { x: at.x, y: ROAD, z: at.z, set: true },
});
const home = (world: World, text: string): Objective => {
  const { name, x, z } = world.define(PLACES, HOME);
  return { text, params: { place: name }, target: { x, z, land: true } };
};
/** Somebody has the ring of the line in their hand, or is after it. */
const hooking = (world: World, d: Drum): Objective | undefined => {
  const t = rigging(world, d.entity);
  return t && t.does !== 'waits' ? { text: 'wire.goal.hooks', params: { who: `${t.who}.name` } } : undefined;
};
/** How far he has got with his end of it, from 0 to 1. */
const SHARE = { goes: 0.05, takes: 0.2, brings: 0.32, ties: 0.45 } as const;

export const wireJob: JobType = {
  make(world) {
    if (!open(world)) return undefined;
    const pay = Math.round((PAY * (1 + 0.25 * Math.max(0, standing(world, TOWN)))) / 5) * 5;
    const place = world.define(PLACES, TOWN).name;
    return {
      about: WIRE,
      client: TOWN,
      asks: 'emil.name',
      title: 'wire.gap.title',
      brief: 'wire.gap.brief',
      params: { place, pay },
      to: 'wire-far',
      pay,
      bonus: BONUS,
      facts: [
        { label: 'haul.fact.load', lines: [{ text: 'wire.fact.drum', params: { kg: 320 } }] },
        { label: 'haul.fact.aboard', lines: [{ text: 'wire.fact.emil' }] },
        { label: 'haul.fact.to', lines: [{ text: 'narrows.bridge' }] },
        { label: 'haul.fact.risk', lines: [{ text: 'wire.fact.risk' }] },
      ],
      stage: 'load',
      data: {},
    };
  },
  presses: (world) => (open(world) ? [{ about: WIRE, hours: hoursTo(world, LATE) }] : []),
  stands: (world) => HOURS(world),

  prepare(world) {
    restock(world);
    const p = findPerson(world, HE);
    if (!p) return;
    p.lives = { place: HOME, home: 'guest', dry: 'awning' };
    if (!inCamp(world, p)) sendHome(world, p, 'bed');
  },
  begin(world) {
    const s = world.state(Wire);
    const since = world.time;
    Object.assign(s, { strung: null, long: false, short: 0, clip: null });
    s.his = { does: 'waits', since };
    s.hers = { does: 'waits', since };
    engage(world, HE, BY);
  },

  step(world, job) {
    const s = world.state(Wire);
    const d = drumOf(world);
    if (job.stage === GIVEN) {
      if (!slid(s, d)) return back(world, s) ? 'done' : undefined;
      // So it was not across after all.
      job.stage = 'cross';
      return 'failed';
    }
    if (!d) return 'failed';
    // Even if it is in pieces by now: the wire is across.
    if (s.strung?.tied && loose(d) && bankOf(d) === 'hers') {
      job.stage = GIVEN;
      return undefined;
    }
    if (spent(world, s, d)) return 'failed';
    job.stage = stageOf(world, s, d, job);
    return undefined;
  },

  objective(world, job) {
    const s = world.state(Wire);
    const d = drumOf(world);
    const you = playerAt(world);
    if (job.stage === GIVEN || !d || !you)
      return home(world, s.hers.does === 'done' ? 'wire.goal.home' : 'wire.goal.fast');
    const busy = hooking(world, d);
    const near = far(you, d.body.p) < 60;
    switch (job.stage) {
      case 'load':
        if (busy) return busy;
        if (loose(d)) return near ? landing(world, 'wire.goal.hop') : home(world, 'wire.goal.back');
        return you.craft.read.landed
          ? { text: 'wire.goal.board', params: { who: 'emil.name' } }
          : home(world, 'wire.goal.emil');
      case 'land':
        return s.short > 0
          ? landing(world, 'wire.goal.short', { m: Math.max(1, Math.round(s.short)) })
          : landing(world, 'wire.goal.land');
      case 'tie': {
        const { does, since } = s.his;
        if (does === 'goes' || does === 'takes' || does === 'brings' || does === 'ties') {
          const more = does === 'ties' ? Math.min(1, (world.time - since) / 8) * 0.55 : 0;
          return { text: 'wire.goal.tie', progress: SHARE[does] + more };
        }
        if (busy) return busy;
        // He knows that you are there, and he is on his way to your hook.
        if (you.craft.read.landed && missing(world, d, you.entity) <= 0)
          return { text: 'wire.goal.hooks', params: { who: `${HE}.name` } };
        return landing(world, 'wire.goal.land');
      }
      case 'cross':
        return setting(stands(d) && bankOf(d) === 'hers' ? 'wire.goal.let' : 'wire.goal.cross', DOWN.hers);
      default:
        // It was put down on the way, and he gets out and hooks it on again.
        if (busy) return busy;
        if (loose(d)) return landing(world, 'wire.goal.hop');
        return setting(stands(d) && bankOf(d) === 'far' ? 'wire.goal.let' : 'wire.goal.far', DOWN.far);
    }
  },

  slip(world, job) {
    const round = (drumOf(world)?.slung.condition ?? 0) > 0.9;
    const care: SlipLine[] = round ? [{ text: 'wire.slip.care', amount: job.bonus }] : [];
    return [{ text: 'wire.slip.fee', amount: job.pay }, ...care, { text: 'wire.slip.table', amount: TABLE }];
  },
  end(world) {
    const s = world.state(Wire);
    stopWork(world);
    // Out there he stays put until somebody fetches him, or until nobody sees how he gets home.
    const p = findPerson(world, HE);
    if (p && !p.aboard && bankAt({ x: p.x, y: p.y ?? 0, z: p.z }) === 'far') p.lives = STAYS;
    // A wire that did not get across is wound up again.
    if (world.state(Jobs).active === null && s.strung && s.hers.does === 'waits' && !delivered(world))
      s.strung = null;
  },
};
/** The drum is down where Ylva can get at it, and the other end is fast. */
const delivered = (world: World): boolean => {
  const d = drumOf(world);
  return d !== undefined && world.state(Wire).strung?.tied === true && loose(d) && bankOf(d) === 'hers';
};
