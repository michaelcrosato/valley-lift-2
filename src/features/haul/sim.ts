import { defineSim, type World } from '#kernel/index.ts';
import { hoursTo, isDark } from '#features/clock/api.ts';
import { addCrate, depot, Hold, leftIn, release, removeCrates, underway } from '#features/cargo/api.ts';
import { standing } from '#features/factions/api.ts';
import {
  clientName,
  GIVEN,
  JOB_TYPES,
  Jobs,
  type Fact,
  type Job,
  type JobType,
  type Objective,
  type Pressing,
  type SlipLine,
} from '#features/jobs/api.ts';
import { isAt, LANDMARKS } from '#features/landmarks/api.ts';
import { HOME } from '#features/outfit/api.ts';
import {
  board,
  engage,
  findPerson,
  leave,
  letGo,
  PEOPLE,
  seated,
  sendHome,
  type PersonData,
} from '#features/people/api.ts';
import { goalOf, LANDINGS, playerAt, PLACES } from '#features/places/api.ts';
import { HAULS, NIGHT, type Haul } from './api.ts';

interface HaulData {
  readonly from: string;
  /** How many crates there were. */
  readonly count: number;
  /** Landmarks behind you. */
  passed: number;
  /** Crates still to be handed over. */
  crates: number[];
  /** Condition of everything that has been. */
  handed: number[];
  /** Riders who have got out where they wanted to be. */
  there: string[];
}
const data = (job: Job): HaulData => job.data as unknown as HaulData;
const hand = (d: HaulData, crate: number, condition: number): void => {
  if (!d.crates.includes(crate)) return;
  d.crates = d.crates.filter((id) => id !== crate);
  d.handed.push(condition);
};
const by = (job: Job): string => `haul:${job.id}`;
/** Metres from a place at which nobody sees any more what lies on the ground there. */
const UNSEEN = 500;

type Choice = readonly [id: string, haul: Haul];

const times = (world: World, id: string): number =>
  world.state(Jobs).done.filter((d) => d.about === id).length;

/** Both of its ends are part of the game, and so is everybody who comes along. */
const whole = (world: World, { from = HOME, to, riders = [] }: Haul): boolean => {
  const places = world.content(PLACES);
  return (
    places.has(from) &&
    (places.has(to) || world.content(LANDINGS).has(to)) &&
    riders.every((r) => findPerson(world, r.who))
  );
};

/** Crates that wait somewhere else have been brought out before you come. Nobody sees them appear. */
const watched = (world: World, { from = HOME }: Haul): boolean => {
  const you = playerAt(world);
  if (!you || from === HOME) return false;
  const { x, z } = world.define(PLACES, from);
  return Math.hypot(you.x - x, you.z - z) < UNSEEN;
};

/** Everything that could be done now. */
const open = (world: World): Choice[] =>
  [...world.content(HAULS)].filter(
    ([id, h]) =>
      whole(world, h) && !watched(world, h) && !(h.once && times(world, id) > 0) && (h.when?.(world) ?? true),
  );

/** What cannot wait, and first what can wait the least. */
const pressing = (world: World): Pressing[] =>
  open(world)
    .flatMap(([about, { urgent }]) =>
      urgent === undefined ? [] : [{ about, hours: urgent === true ? 0 : hoursTo(world, urgent) }],
    )
    .sort((a, b) => a.hours - b.hours);

/** What cannot wait, or what went wrong, or something that has not been done, or not lately. */
const choose = (world: World): Choice | undefined => {
  const { again, done } = world.state(Jobs);
  const last = (id: string): number => done.findLastIndex((d) => d.about === id);
  const all = open(world);
  const first = pressing(world)[0]?.about;
  return (
    all.find(([id]) => id === first) ??
    all.find(([id]) => id === again?.about) ??
    all.sort(([a], [b]) => times(world, a) - times(world, b) || last(a) - last(b))[0]
  );
};

/** What is alike goes into one line. */
const loads = ({ crates = [] }: Haul): Fact['lines'] => {
  const alike = new Map<string, { what: string; kg: number; n: number }>();
  for (const { kind, mass } of crates) {
    const id = `${kind} ${mass}`;
    const line = alike.get(id) ?? { what: `cargo.${kind}`, kg: mass, n: 0 };
    line.n++;
    alike.set(id, line);
  }
  return [...alike.values()].map(({ n, what, kg }) =>
    n > 1
      ? { text: 'haul.fact.crates', params: { n, what, kg } }
      : { text: 'haul.fact.crate', params: { what, kg } },
  );
};

const facts = (world: World, h: Haul): Fact[] =>
  [
    { label: 'haul.fact.load', lines: loads(h) },
    {
      label: 'haul.fact.aboard',
      lines: (h.riders ?? []).map((r) => ({ text: r.note ?? world.define(PEOPLE, r.who).name })),
    },
    {
      label: 'haul.fact.from',
      lines: h.from === undefined || h.from === HOME ? [] : [{ text: world.define(PLACES, h.from).name }],
    },
    { label: 'haul.fact.to', lines: [{ text: goalOf(world, h.to).name }] },
    { label: 'haul.fact.risk', lines: h.risk === undefined ? [] : [{ text: h.risk }] },
  ].filter((f) => f.lines.length > 0);

const riders = (world: World, job: Job): PersonData[] =>
  (world.content(HAULS).get(job.about)?.riders ?? []).flatMap((r) => findPerson(world, r.who) ?? []);

const spot = (world: World, id: string): NonNullable<Objective['target']> => {
  const { x, z } = goalOf(world, id);
  return { x, z, land: true };
};

/** It stands where the job ends. */
const arrived = (world: World, job: Job, at: NonNullable<ReturnType<typeof playerAt>>): boolean => {
  const goal = goalOf(world, job.to);
  return at.craft.read.landed && Math.hypot(at.x - goal.x, at.z - goal.z) <= goal.radius;
};

const haul: JobType = {
  make(world) {
    const [about, h] = choose(world) ?? [];
    if (about === undefined || !h) return undefined;
    const from = h.from ?? HOME;
    const crates = h.crates ?? [];
    const kg = crates.reduce((n, c) => n + c.mass, 0);
    // People who trust you pay a little more.
    const pay = Math.round((h.pay * (1 + 0.25 * Math.max(0, standing(world, h.client)))) / 5) * 5;
    const place = goalOf(world, h.to).name;
    return {
      about,
      client: h.client,
      asks: h.asks ?? clientName(world, h.client),
      title: `${about}.title`,
      brief: `${about}.brief`,
      params: { count: crates.length, kg, place, pay },
      to: h.to,
      pay,
      bonus: h.bonus,
      ...(h.terms && { terms: h.terms }),
      facts: facts(world, h),
      stage: 'load',
      data: { from, count: crates.length, passed: 0, crates: [], handed: [], there: [] },
    };
  },

  knows(world, job) {
    const h = world.content(HAULS).get(job.about);
    return h !== undefined && whole(world, h);
  },
  presses: pressing,
  stands: (world, job) => world.content(HAULS).get(job.about)?.when?.(world) ?? true,

  prepare(world, job) {
    const d = data(job);
    const { crates = [] } = world.define(HAULS, job.about);
    d.crates = crates.map((c) => addCrate(world, d.from, { ...c, to: job.to, ready: false }));
    // Whoever set out with you last time has walked back, and mended what was broken. Also somebody who had got out
    // already when it went wrong.
    for (const p of riders(world, job)) {
      const first = world.define(PEOPLE, p.who).lives;
      if ('place' in first && first.place === d.from) p.lives = first;
      if (!p.aboard) sendHome(world, p);
      if (p.holds) p.holds.condition = 1;
    }
  },

  offered(world, job) {
    if (world.define(HAULS, job.about).early) release(world, data(job).crates);
  },

  begin(world, job) {
    release(world, data(job).crates);
  },

  step(world, job) {
    const { riders: along = [], ends } = world.define(HAULS, job.about);
    const wanted = ends?.(world) === false;
    if (job.stage === GIVEN) return wanted ? undefined : 'done';
    const at = playerAt(world);
    if (!at) return undefined;
    const d = data(job);
    // Whatever lies there has been handed over, also what somebody flew in before they had said yes.
    for (const c of depot(world, job.to)) hand(d, c.id, c.condition);
    if (job.stage === 'load') {
      const hold = world.get(at.entity, Hold)?.crates ?? [];
      const coming = riders(world, job);
      for (const p of coming)
        if (at.place === d.from && !p.aboard && p.order === null && engage(world, p.who, by(job)))
          board(p, at.entity);
      if (d.crates.every((c) => hold.some((q) => q.id === c)) && coming.every((p) => seated(p, at.entity)))
        job.stage = 'fly';
      return undefined;
    }
    const there = arrived(world, job, at);
    if (job.stage === 'fly') {
      pass(world, job, at);
      if (there) job.stage = 'unload';
      return undefined;
    }
    if (!there) {
      job.stage = 'fly';
      return undefined;
    }
    for (const r of along) {
      const p = findPerson(world, r.who);
      if (!p || d.there.includes(r.who)) continue;
      if (p.aboard) {
        if (p.order === null) leave(p);
        continue;
      }
      d.there.push(r.who);
      if (p.holds) d.handed.push(p.holds.condition);
      p.lives = r.lives;
      letGo(world, r.who, by(job));
    }
    if (d.crates.length > 0 || !riders(world, job).every((p) => d.there.includes(p.who))) return undefined;
    if (!wanted) return 'done';
    job.stage = GIVEN;
    return undefined;
  },

  objective(world, job) {
    const next = (stage: string): Objective | undefined =>
      world.define(HAULS, job.about).goal?.(world, stage);
    if (job.stage === GIVEN) return next(GIVEN) ?? { text: 'haul.goal.given' };
    const d = data(job);
    const at = playerAt(world);
    const place = goalOf(world, job.to).name;
    const moving = at?.place === undefined ? 0 : underway(world, at.place);
    if (job.stage === 'load') {
      // Over the pad is not on it.
      if (at?.place !== d.from || !at.craft.read.landed)
        return {
          text: 'haul.goal.back',
          params: { place: world.define(PLACES, d.from).name },
          target: spot(world, d.from),
        };
      const hold = world.get(at.entity, Hold)?.crates ?? [];
      const done = d.count - d.crates.filter((id) => !hold.some((c) => c.id === id)).length;
      if (done < d.count)
        return {
          text: 'haul.goal.load',
          params: { done, total: d.count },
          progress: (done + moving) / d.count,
        };
      const last = riders(world, job).find((p) => !seated(p, at.entity));
      if (last) return { text: 'haul.goal.board', params: { who: last.name } };
    }
    // Everything is in, so it goes on to the next stage at any moment.
    if (job.stage === 'load' || job.stage === 'fly') {
      const ahead = (world.define(HAULS, job.about).via ?? []).slice(d.passed).flatMap((id) => {
        const l = world.content(LANDMARKS).get(id);
        return l ? [l] : [];
      });
      const [first] = ahead;
      const by = ahead.find((l) => l.name !== undefined)?.name;
      return {
        text: by === undefined ? 'haul.goal.land' : 'haul.goal.via',
        params: { place, by: by ?? '' },
        target: first ? { x: first.x, z: first.z } : spot(world, job.to),
        ...next('fly'),
      };
    }
    const own = next(job.stage);
    if (own) return own;
    return d.crates.length > 0
      ? {
          text: 'haul.goal.unload',
          params: { done: d.count - d.crates.length, total: d.count },
          progress: (d.count - d.crates.length + moving) / d.count,
        }
      : { text: 'haul.goal.out', params: { who: riders(world, job).find((p) => p.aboard)?.name ?? '' } };
  },

  slip(world, job) {
    const h = world.define(HAULS, job.about);
    const { handed } = data(job);
    // One broken thing is not made good by the rest.
    const state = handed.reduce((n, c) => Math.min(n, c), 1);
    const kept = (): SlipLine =>
      state >= 0.97
        ? { text: 'haul.slip.care', amount: job.bonus }
        : { text: 'haul.slip.broken', amount: state < 0.8 ? -Math.round(job.pay * (0.85 - state) * 0.5) : 0 };
    const counted = ({ of, each, text }: NonNullable<Haul['pieces']>): SlipLine => {
      const n = handed.reduce((sum, condition) => sum + leftIn(world, { kind: of, condition }), 0);
      return { text, params: { n }, amount: n * each };
    };
    const lines: SlipLine[] = [
      { text: h.fee ?? 'haul.slip.fee', amount: job.pay },
      { text: 'haul.slip.night', amount: isDark(world) ? Math.round((job.pay * NIGHT) / 5) * 5 : 0 },
      h.pieces ? counted(h.pieces) : kept(),
    ];
    const extras = typeof h.extras === 'function' ? h.extras(world) : (h.extras ?? []);
    return [...lines, ...extras].filter((l) => l.amount !== 0);
  },

  end(world, job) {
    removeCrates(world, data(job).crates);
    for (const p of riders(world, job)) letGo(world, p.who, by(job));
  },
};

/** What was delivered is carried indoors while nobody looks on, unless a job still counts it. */
const tidy = (world: World): void => {
  const { coming, offer, active, aside } = world.state(Jobs);
  const counted = new Set(
    [coming, offer, active, aside].flatMap((j) => (j?.type === 'haul' ? data(j).crates : [])),
  );
  const you = playerAt(world);
  for (const [id, place] of world.content(PLACES)) {
    if (you && Math.hypot(you.x - place.x, you.z - place.z) < UNSEEN) continue;
    const gone = depot(world, id).filter((c) => c.to === id && !c.kept && !counted.has(c.id));
    if (gone.length > 0)
      removeCrates(
        world,
        gone.map((c) => c.id),
      );
  }
};

/** A landmark is behind you when you reach it, or when you are past it some other way. */
const pass = (world: World, job: Job, at: { readonly x: number; readonly z: number }): void => {
  const d = data(job);
  const id = world.define(HAULS, job.about).via?.[d.passed];
  const next = id === undefined ? undefined : world.content(LANDMARKS).get(id);
  if (id === undefined) return;
  const goal = goalOf(world, job.to);
  const left = (p: { readonly x: number; readonly z: number }): number =>
    Math.hypot(goal.x - p.x, goal.z - p.z);
  if (!next || isAt(world, id) || left(at) < left(next) - 60) d.passed++;
};

export default defineSim({
  id: 'haul',
  requires: ['jobs', 'cargo', 'people', 'landmarks', 'clock'],
  content: [JOB_TYPES.entry('haul', haul)],
  systems: [{ id: 'haul.tidy', phase: 'story', every: 2, run: tidy }],
  on: {
    // Where there is no cart nothing is left lying: somebody has walked off with it.
    'cargo:unloaded'({ crate, condition, place }, world) {
      const { active } = world.state(Jobs);
      if (active?.type === 'haul' && active.to === place) hand(data(active), crate, condition);
    },
  },
});
