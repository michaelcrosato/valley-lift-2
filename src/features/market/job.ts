import { quatToHeading, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Arnica, BASKET } from '#features/arnica/api.ts';
import { addCrate, cartAt, depot, Hold, release, removeCrates, underway } from '#features/cargo/api.ts';
import { reached } from '#features/casper/api.ts';
import { between, hourOf, hoursTo } from '#features/clock/api.ts';
import { goes } from '#features/ferry/api.ts';
import { foggy } from '#features/fog/api.ts';
import {
  finished,
  GIVEN,
  hoursSince,
  type Job,
  type JobType,
  type NewJob,
  type Objective,
} from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import {
  board,
  engage,
  findPerson,
  goTo,
  leave,
  letGo,
  seated,
  type PersonData,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { goalOf, PLACES, playerAt } from '#features/places/api.ts';
import { staysDry } from '#features/showers/api.ts';
import { found, Teasel } from '#features/teasel/api.ts';
import {
  AGAIN,
  atTable,
  BELL,
  BY,
  GOODS,
  LASTS,
  Market,
  MARKET,
  minutesLeft,
  SHE,
  TOWN,
  type Ware,
} from './api.ts';
import { onBridge } from './hers.ts';
import { mark } from './spots.ts';
import { closes, dataOf } from './stalls.ts';

/** Money: a share of her peaches, for every other table that stood at the bell, for one that came late, and for a mess. */
const PAY = { peaches: 90, late: 55, stall: 30, after: 15, blown: 10 } as const;
/** When it is offered, and until when it can wait. Later than that nobody gets round the valley before ten. */
const HOURS = between(6.2, 7.9);
const LATE = 8.2;
/** Hours from one to the next, and after which nobody waits any more for somebody who never came. */
const MORE = 90;
const GIVES = 11.6;
/** Another stop only becomes the next one if it is so much nearer, metres. */
const SWAPS = 150;
/** Seconds that the last one to come has at least. */
const LAST = 55;
/** Where she stands to tie something to the windscreen, in the craft's axes, and seconds that it takes her. */
const TIES = { x: 1.18, z: -3.15, turn: -62, high: 1.55, lasts: 5 } as const;

/** What there is to sell, and whether you have to fetch it. */
const wares = (world: World): { fetch: Ware[]; there: Ware[] } => {
  const fetch: Ware[] = ['peaches', 'carved'];
  const there: Ware[] = [];
  if (goes(world)) there.push('cloth');
  else if (found(world) && world.state(Teasel).visits >= 2) fetch.push('cloth');
  // Since the cows are down she makes it in the town.
  if (world.state(Arnica).closed) there.push('cheese');
  else if (finished(BASKET)(world)) fetch.push('cheese');
  return { fetch, there };
};
const TABLES = 3;
const fits = (world: World): boolean => {
  const { fetch, there } = wares(world);
  return (
    fetch.length + there.length >= TABLES &&
    onNet(TOWN)(world) &&
    reached('home')(world) &&
    Math.min(hoursSince(world, MARKET), hoursSince(world, AGAIN)) > MORE
  );
};
const fair = (world: World): boolean => !foggy(world) && staysDry([TOWN, HOME], 5)(world);

/** It has not left this place, though somebody there may have it on the cart already. */
const standsAt = (world: World, place: string, id: number | undefined): boolean =>
  id !== undefined &&
  (depot(world, place).some((c) => c.id === id) || cartAt(world, place).task?.crate === id);
/** Everything that still waits for you somewhere. */
const waiting = (world: World, job: Job): Ware[] => {
  const d = dataOf(job);
  return (d.fetch ?? []).filter((ware) =>
    ware === 'carved'
      ? d.carved === undefined
      : ware !== 'peaches' && standsAt(world, GOODS[ware].from, d[ware]),
  );
};
const spotOf = (world: World, ware: Ware): { x: number; z: number; y?: number; heading?: number } => {
  if (ware === 'carved') return { x: mark.x, z: mark.z, y: mark.y, heading: mark.heading };
  const { x, z } = world.define(PLACES, GOODS[ware].from);
  return { x, z };
};
/** Something has come, and is not on its table yet. */
const unpacks = (world: World, job: Job): boolean => {
  const d = dataOf(job);
  return (
    Object.keys(world.state(Market).brings).length > 0 ||
    (d.fetch ?? []).some((ware) => standsAt(world, TOWN, d[ware]))
  );
};

/** She ties two spans of wool to the outside of your windscreen, where you see it. True once it is there. */
const ties = (world: World, job: Job, p: PersonData): boolean => {
  const s = world.state(Market);
  const you = playerAt(world);
  if (s.wool !== 'bought' || !you) return true;
  const body = world.need(you.entity, Body);
  const craft = { x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) };
  const by = {
    ...fromSite(craft, TIES.x, TIES.z),
    heading: craft.heading + (TIES.turn * Math.PI) / 180,
  };
  if (you.craft.read.landedFor < 1 || !goTo(world, p, by)) {
    delete job.data['tied'];
    p.works = null;
    return false;
  }
  if (job.data['tied'] === undefined) world.emit('market:ties', { x: by.x, y: body.p.y, z: by.z });
  const since = (job.data['tied'] ??= world.time) as number;
  p.works ??= { does: 'twist', high: TIES.high, until: since + TIES.lasts };
  if (world.time - since < TIES.lasts) return false;
  p.works = null;
  s.wool = 'tied';
  world.emit('market:tied', { craft: you.entity });
  return true;
};

export const marketJob: JobType = {
  make(world): NewJob | undefined {
    if (!fits(world) || !HOURS(world) || !fair(world)) return undefined;
    const { fetch, there } = wares(world);
    const again = world.state(Market).held > 0;
    return {
      about: again ? AGAIN : MARKET,
      client: TOWN,
      asks: 'dagny.name',
      title: again ? 'market.again.title' : 'market.title',
      brief: again ? 'market.again.brief' : 'market.brief',
      params: {},
      to: TOWN,
      pay: PAY.peaches,
      bonus: (fetch.length + there.length - 1) * PAY.stall,
      terms: { text: 'market.terms', params: { each: PAY.stall } },
      facts: [
        {
          label: 'haul.fact.load',
          lines: fetch.map((ware) => ({
            text: 'market.fact.fetch',
            params: { what: `cargo.${ware}`, place: GOODS[ware].name },
          })),
        },
        { label: 'haul.fact.aboard', lines: [{ text: 'market.fact.her' }] },
        { label: 'haul.fact.to', lines: [{ text: world.define(PLACES, TOWN).name }] },
        { label: 'haul.fact.risk', lines: [{ text: 'market.fact.risk' }] },
      ],
      stage: 'load',
      data: { fetch, there },
    };
  },
  presses: (world) =>
    fits(world) && HOURS(world) && fair(world)
      ? [{ about: world.state(Market).held > 0 ? AGAIN : MARKET, hours: hoursTo(world, LATE) }]
      : [],
  stands: (world) => hourOf(world) < LATE && hourOf(world) > 6 && !foggy(world),

  prepare(world, job) {
    const d = dataOf(job);
    for (const ware of d.fetch ?? []) {
      if (ware === 'carved') continue;
      const { from, mass } = GOODS[ware];
      d[ware] = addCrate(world, from, { kind: ware, mass, fragile: 0, to: TOWN, ready: false });
    }
  },
  begin(world, job) {
    const { peaches, cloth, cheese } = dataOf(job);
    release(
      world,
      [peaches, cloth, cheese].filter((id) => id !== undefined),
    );
    Object.assign(world.state(Market), {
      ...{ out: true, stands: {}, sells: {}, brings: {}, waits: {}, blown: [], left: {} },
      ...{ bell: null, over: false },
    });
  },

  step(world, job) {
    if (job.stage === GIVEN) return 'done';
    const s = world.state(Market);
    const d = dataOf(job);
    const you = playerAt(world);
    const p = findPerson(world, SHE);
    if (!you || !p) return undefined;
    const { landed } = you.craft.read;
    const at = (place: string): boolean => {
      const goal = goalOf(world, place);
      return landed && Math.hypot(you.x - goal.x, you.z - goal.z) <= goal.radius;
    };
    const near = (ware: Ware): number => {
      const { x, z } = spotOf(world, ware);
      return Math.hypot(you.x - x, you.z - z);
    };
    const left = waiting(world, job);
    const next = left.reduce<Ware | undefined>((a, b) => (a && near(a) <= near(b) ? a : b), undefined);
    if (next === undefined) delete d.next;
    else if (!d.next || !left.includes(d.next) || near(next) + SWAPS < near(d.next)) d.next = next;
    /** She gets out where the market is, and nowhere else. */
    const lands = (): void => {
      if (!p.aboard) return;
      if (at(TOWN)) {
        if (p.order === null) leave(p, atTable(world, 'peaches', 1));
      } else if (p.order?.to === 'leave') p.order = null;
    };
    const gets = (): boolean => {
      if (!p.aboard && p.order === null && engage(world, SHE, BY)) board(p, you.entity);
      return seated(p, you.entity);
    };
    const ends = (): void => {
      const count = Object.keys(s.stands).length;
      s.over = true;
      if (count > 0) s.held++;
      closes(world);
      world.emit('market:over', { count });
      job.stage = p.aboard ? 'home' : 'back';
    };
    switch (job.stage) {
      case 'load': {
        const loaded = world.get(you.entity, Hold)?.crates.some((c) => c.id === d.peaches) === true;
        if (loaded && at(HOME) && gets()) job.stage = 'round';
        return undefined;
      }
      case 'round':
        lands();
        if (s.bell !== null) job.stage = 'market';
        else if (hourOf(world) > GIVES && !unpacks(world, job)) ends();
        return undefined;
      case 'market': {
        lands();
        const last = Math.max(s.bell ?? world.time, ...Object.values(s.stands));
        const comes = unpacks(world, job) || (p.aboard !== null && hourOf(world) < GIVES);
        if (!comes && world.time - (s.bell ?? world.time) > LASTS && world.time - last > LAST) ends();
        return undefined;
      }
      case 'back':
        if (at(TOWN) && (p.aboard !== null || p.order !== null || ties(world, job, p)) && gets())
          job.stage = 'home';
        return undefined;
      case 'home':
        if (at(HOME)) job.stage = 'out';
        return undefined;
      default:
        if (!p.aboard) {
          letGo(world, SHE, BY);
          job.stage = GIVEN;
        } else if (landed && p.order === null) leave(p);
        else if (!landed) {
          p.order = null;
          job.stage = 'home';
        }
        return undefined;
    }
  },

  objective(world, job): Objective | undefined {
    const s = world.state(Market);
    const d = dataOf(job);
    const you = playerAt(world);
    const who = 'dagny.name';
    if (!you) return undefined;
    const at = (id: string): boolean => you.craft.read.landed && you.place === id;
    const to = (id: string): { place: string; target: NonNullable<Objective['target']> } => {
      const { x, z, name } = world.define(PLACES, id);
      return { place: name, target: { x, z, land: true } };
    };
    switch (job.stage) {
      case 'load': {
        const { place, target } = to(HOME);
        if (!at(HOME)) return { text: 'haul.goal.back', params: { place }, target };
        const done = world.get(you.entity, Hold)?.crates.some((c) => c.id === d.peaches) === true;
        if (done) return { text: 'haul.goal.board', params: { who } };
        return { text: 'haul.goal.load', params: { done: 0, total: 1 }, progress: underway(world, HOME) };
      }
      case 'round':
      case 'market': {
        const rang = s.bell !== null || hourOf(world) >= BELL;
        const minutes = minutesLeft(world);
        const { next } = d;
        const sits = findPerson(world, SHE)?.aboard !== null;
        // Whoever has landed there wants to know how it is getting on, and not where to go next.
        if (at(TOWN) && (sits || unpacks(world, job))) return { text: 'market.goal.stalls' };
        if (next) {
          const { from, name } = GOODS[next];
          const stands = next === 'carved' ? onBridge(world) : at(from);
          if (stands)
            return {
              text: 'haul.goal.load',
              params: { done: 0, total: 1 },
              progress: next === 'carved' ? 0 : underway(world, from),
            };
          const params = { what: `cargo.${next}`, place: name };
          return {
            ...(rang
              ? { text: 'market.goal.late', params }
              : { text: 'market.goal.fetch', params: { ...params, minutes } }),
            target: { ...spotOf(world, next), land: true },
          };
        }
        const { place, target } = to(TOWN);
        if (at(TOWN) || Object.keys(s.stands).length === (d.fetch ?? []).length + (d.there ?? []).length)
          return {
            text: 'market.goal.on',
            progress: s.bell === null ? 0 : Math.min(1, (world.time - s.bell) / LASTS),
          };
        return rang
          ? { text: 'market.goal.begun', params: { place }, target }
          : { text: 'market.goal.town', params: { place, minutes }, target };
      }
      case 'back': {
        const { place, target } = to(TOWN);
        if (!at(TOWN)) return { text: 'market.goal.back', params: { place }, target };
        return s.wool === 'bought'
          ? { text: 'market.goal.wool' }
          : { text: 'haul.goal.board', params: { who } };
      }
      case 'home': {
        const { place, target } = to(HOME);
        return { text: 'haul.goal.land', params: { place }, target };
      }
      case 'out':
        return { text: 'haul.goal.out', params: { who } };
      default:
        return { text: 'haul.goal.given' };
    }
  },

  slip(world) {
    const { stands, bell, blown } = world.state(Market);
    const others = Object.entries(stands).flatMap(([ware, at]) => (ware === 'peaches' ? [] : [at]));
    const early = others.filter((at) => at <= (bell ?? 0) + 1).length;
    const late = others.length - early;
    const hers = stands.peaches;
    return [
      hers === undefined
        ? { text: 'market.slip.none', amount: 0 }
        : hers <= (bell ?? 0) + 1
          ? { text: 'market.slip.peaches', amount: PAY.peaches }
          : { text: 'market.slip.peaches.late', amount: PAY.late },
      ...(early > 0
        ? [{ text: 'market.slip.stalls', params: { n: early, each: PAY.stall }, amount: early * PAY.stall }]
        : []),
      ...(late > 0
        ? [{ text: 'market.slip.late', params: { n: late, each: PAY.after }, amount: late * PAY.after }]
        : []),
      ...(blown.length > 0
        ? [{ text: 'market.slip.blown', params: { n: blown.length }, amount: -blown.length * PAY.blown }]
        : []),
    ];
  },

  end(world, job) {
    const { peaches, carved, cloth, cheese } = dataOf(job);
    removeCrates(
      world,
      [peaches, carved, cloth, cheese].filter((id) => id !== undefined),
    );
    world.state(Market).over = true;
    closes(world);
  },
};
