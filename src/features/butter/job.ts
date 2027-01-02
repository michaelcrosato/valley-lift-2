import type { World } from '#kernel/index.ts';
import { between, isDark } from '#features/clock/api.ts';
import { addCrate, depot, Hold, release, removeCrates, underway } from '#features/cargo/api.ts';
import { Cows } from '#features/cows/api.ts';
import { standing } from '#features/factions/api.ts';
import { blind } from '#features/fog/api.ts';
import {
  GIVEN,
  hoursSince,
  type Job,
  type JobType,
  type NewJob,
  type Objective,
} from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { board, engage, findPerson, leave, letGo, seated, sendHome } from '#features/people/api.ts';
import { goalOf, PLACES, playerAt, standAt } from '#features/places/api.ts';
import { staysDry } from '#features/showers/api.ts';
import { said } from '#features/talk/api.ts';
import {
  AGAIN,
  ANSWERS,
  ashore,
  Butter,
  BUTTER,
  BY,
  dishOf,
  dozes,
  EACH,
  FROM,
  KILOS,
  met,
  STEPS,
  stuffOf,
  TALKS,
  TO,
  TROUGH,
  type Dish,
} from './api.ts';
import { begin, stop } from './meet.ts';

/** Money for flying like that, for cream that is as stiff as a cloud, and for ten minutes of quiet. */
const PAY = { first: 150, again: 95, whipped: 30, slept: 20 } as const;
const [KG, FRAGILE] = [95, 0.3];
/** So many cows give more than a town can drink, and so many hours later there is as much again. */
const COWS = 3;
const MORE = 38;
/** When it is offered, and until when it can wait. */
const HOURS = between(7.8, 13.6);
const LATE = between(7.8, 15.4);
/** Seconds without any shaking before somebody says so, and how long she has to have been left behind for. */
const IDLE = 7;

const first = (job: Pick<Job, 'about'>): boolean => job.about === BUTTER;
const fits = (world: World): boolean =>
  world.state(Cows).down.length >= COWS &&
  (said('teasel.breakfast')(world) || said('teasel.breakfast.dare')(world)) &&
  onNet(FROM)(world) &&
  Math.min(hoursSince(world, BUTTER), hoursSince(world, AGAIN)) > MORE;
const sees = (world: World): boolean => !blind(world, TO) && !blind(world, FROM);

interface Data {
  /** The trough, what was in it when they lifted the lid, and how much of it had stayed in there. */
  crate?: number;
  dish?: Dish;
  left?: number;
  /** She was asleep when you put her down. */
  slept?: boolean;
}
const data = (job: Job): Data => job.data;
const kilos = ({ left = 1 }: Data): number => Math.round(KILOS * left);

export const butterJob: JobType = {
  make(world): NewJob | undefined {
    if (!fits(world) || !HOURS(world) || !sees(world) || !staysDry([FROM, TO], 2)(world)) return undefined;
    const again = met(world);
    const fee = again ? PAY.again : PAY.first;
    return {
      about: again ? AGAIN : BUTTER,
      client: FROM,
      asks: 'sorrel.tilda.name',
      title: again ? 'butter.again.title' : 'butter.title',
      brief: again ? 'butter.again.brief' : 'butter.brief',
      params: {},
      to: TO,
      pay: Math.round((fee * (1 + 0.25 * Math.max(0, standing(world, FROM)))) / 5) * 5,
      bonus: KILOS * EACH,
      terms: { text: 'butter.terms', params: { each: EACH } },
      facts: [
        {
          label: 'haul.fact.load',
          lines: [{ text: 'haul.fact.crate', params: { what: `cargo.${TROUGH}`, kg: KG } }],
        },
        ...(again ? [] : [{ label: 'haul.fact.aboard', lines: [{ text: 'butter.fact.tilda' }] }]),
        { label: 'haul.fact.from', lines: [{ text: world.define(PLACES, FROM).name }] },
        { label: 'haul.fact.to', lines: [{ text: world.define(PLACES, TO).name }] },
        { label: 'haul.fact.risk', lines: [{ text: 'butter.fact.risk' }] },
      ],
      stage: 'fetch',
      data: {},
    };
  },
  stands: (world) => LATE(world) && sees(world),

  prepare(world, job) {
    job.data.crate = addCrate(world, FROM, {
      kind: TROUGH,
      mass: KG,
      fragile: FRAGILE,
      to: TO,
      ready: false,
    });
    Object.assign(world.state(Butter), { churned: 0, idle: 0, dry: 0 });
    // Whoever did not get there last time has walked back since.
    const p = first(job) ? findPerson(world, TALKS) : undefined;
    if (p && !p.aboard && p.busy === BY) sendHome(world, p);
  },
  begin(world, job) {
    release(world, [data(job).crate!]);
  },

  step(world, job) {
    if (job.stage === GIVEN) return 'done';
    const s = world.state(Butter);
    const d = data(job);
    const you = playerAt(world);
    if (!you) return undefined;
    const { landed } = you.craft.read;
    const at = (place: string): boolean => {
      const goal = goalOf(world, place);
      return landed && Math.hypot(you.x - goal.x, you.z - goal.z) <= goal.radius;
    };
    const p = first(job) ? findPerson(world, TALKS) : undefined;
    const loaded = world.get(you.entity, Hold)?.crates.some((c) => c.id === d.crate) === true;
    switch (job.stage) {
      case 'fetch':
        if (p && at(FROM) && !p.aboard && p.order === null && engage(world, TALKS, BY)) board(p, you.entity);
        if (loaded && (!p || seated(p, you.entity))) job.stage = 'fly';
        return undefined;
      case 'fly':
        if (at(TO)) job.stage = 'unload';
        return undefined;
      case 'unload': {
        const there = depot(world, TO).find((c) => c.id === d.crate);
        if (!at(TO)) {
          if (!there && (!p || p.aboard)) job.stage = 'fly';
          return undefined;
        }
        if (p?.aboard && p.order === null)
          leave(p, standAt(world.define(PLACES, TO), { x: -5, z: 0.6, turn: -90 }));
        if (!there || p?.aboard) return undefined;
        Object.assign(d, { dish: dishOf(s.churned), left: there.condition });
        begin(world, there, !p);
        job.stage = 'meet';
        return undefined;
      }
      case 'meet':
        if (!s.meet) job.stage = p ? 'back' : GIVEN;
        return undefined;
      case 'back':
        if (!p) return 'failed';
        if (at(TO) && !p.aboard && p.order === null && engage(world, TALKS, BY)) board(p, you.entity);
        if (seated(p, you.entity)) job.stage = 'home';
        return undefined;
      case 'home':
        if (!at(FROM)) return undefined;
        // Nobody wakes her up for it.
        if (s.nap?.asleep) {
          d.slept = true;
          return undefined;
        }
        job.stage = 'out';
        return undefined;
      default:
        if (!p?.aboard) {
          letGo(world, TALKS, BY);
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
    const s = world.state(Butter);
    const you = playerAt(world);
    const who = 'sorrel.tilda.name';
    if (!you) return undefined;
    const at = (id: string): boolean => you.craft.read.landed && you.place === id;
    const to = (id: string): { place: string; target: NonNullable<Objective['target']> } => {
      const { x, z, name } = world.define(PLACES, id);
      return { place: name, target: { x, z, land: true } };
    };
    switch (job.stage) {
      case 'fetch': {
        const { place, target } = to(FROM);
        if (!at(FROM)) return { text: 'haul.goal.back', params: { place }, target };
        const done = world.get(you.entity, Hold)?.crates.some((c) => c.id === data(job).crate) === true;
        if (done) return { text: 'haul.goal.board', params: { who } };
        return {
          text: 'haul.goal.load',
          params: { done: 0, total: 1 },
          progress: underway(world, FROM),
        };
      }
      case 'fly': {
        const { place, target } = to(TO);
        const stuff = stuffOf(s.churned);
        if (stuff === 'butter') return { text: 'butter.goal.done', params: { place }, target };
        return {
          text: s.idle > IDLE ? 'butter.goal.smooth' : `butter.goal.${stuff}`,
          params: { place },
          target,
          progress: s.churned,
        };
      }
      case 'unload':
        if (!at(TO))
          return { text: 'haul.goal.land', params: { place: to(TO).place }, target: to(TO).target };
        return {
          text: 'haul.goal.unload',
          params: { done: 0, total: 1 },
          progress: underway(world, TO),
        };
      case 'meet':
        return {
          text: s.meet?.alone ? 'butter.goal.open' : 'butter.goal.meet',
          progress: s.meet ? STEPS.indexOf(s.meet.step) / STEPS.length : 1,
        };
      case 'back': {
        const { place, target } = to(TO);
        if (at(TO)) return { text: 'haul.goal.board', params: { who } };
        return { text: 'butter.goal.fetch', params: { place }, target };
      }
      case 'home': {
        const { place, target } = to(FROM);
        if (at(FROM)) return { text: 'butter.goal.still' };
        return { text: dozes(world) ? 'butter.goal.asleep' : 'haul.goal.land', params: { place }, target };
      }
      case 'out':
        return { text: 'haul.goal.out', params: { who } };
      default:
        return { text: 'haul.goal.given' };
    }
  },

  slip(world, job) {
    const d = data(job);
    const n = kilos(d);
    return [
      { text: first(job) ? 'butter.slip.fee' : 'butter.slip.again', amount: job.pay },
      d.dish === 'butter'
        ? { text: 'butter.slip.butter', params: { n, each: EACH }, amount: n * EACH }
        : d.dish === 'whipped'
          ? { text: 'butter.slip.whipped', amount: PAY.whipped }
          : { text: 'butter.slip.cream', amount: 0 },
      ...(d.slept ? [{ text: 'butter.slip.slept', amount: PAY.slept }] : []),
      ...(isDark(world) ? [{ text: 'haul.slip.night', amount: 20 }] : []),
    ];
  },

  end(world, job) {
    const { crate } = data(job);
    // What has been handed over stays where it is, until nobody looks.
    if (crate !== undefined && !depot(world, TO).some((c) => c.id === crate)) removeCrates(world, [crate]);
    stop(world);
    letGo(world, ANSWERS, BY);
    // Whoever is not at home yet is nobody else's until she is.
    if (ashore(world)) letGo(world, TALKS, BY);
  },
};
