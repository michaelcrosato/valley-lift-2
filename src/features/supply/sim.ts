import { defineSim, type World } from '#kernel/index.ts';
import { addCrate, depot, Hold, type Crate } from '#features/cargo/api.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import {
  firstJob,
  JOB_TYPES,
  Jobs,
  perJob,
  waited,
  workedBefore,
  working,
  type Job,
  type JobType,
} from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt, playerAt, PLACES } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { remark } from '#features/talk/api.ts';

/** Take crates from one place to another. */
interface Supply {
  readonly from: string;
  readonly load: readonly Pick<Crate, 'kind' | 'mass' | 'fragile'>[];
  /** The way round: spots to fly over before the end. */
  readonly via: readonly { readonly x: number; readonly z: number }[];
  passed: number;
  crates: number[];
  /** Condition of what has been handed over. */
  handed: number[];
}
const data = (job: Job): Supply => job.data as unknown as Supply;

/** What Open Hands needs carried. The first is the first job of the game. */
const LOADS = [
  {
    id: 'medicine',
    crates: [
      { kind: 'medicine', mass: 240, fragile: 0.7 },
      { kind: 'plasma', mass: 180, fragile: 1 },
      { kind: 'medicine', mass: 240, fragile: 0.7 },
    ],
    pay: 420,
    bonus: 120,
  },
  {
    id: 'flour',
    crates: [
      { kind: 'flour', mass: 330, fragile: 0.15 },
      { kind: 'flour', mass: 330, fragile: 0.15 },
      { kind: 'blankets', mass: 150, fragile: 0 },
    ],
    pay: 360,
    bonus: 60,
  },
  {
    id: 'pump',
    crates: [
      { kind: 'pump', mass: 410, fragile: 0.55 },
      { kind: 'tools', mass: 260, fragile: 0.3 },
    ],
    pay: 400,
    bonus: 100,
  },
] as const;

const where = (
  world: World,
): { x: number; z: number; place: string | undefined; landed: boolean; load: Crate[] } => {
  const p = playerCraft(world);
  if (!p) return { x: 0, z: 0, place: undefined, landed: false, load: [] };
  const { x, z } = world.need(p.entity, Body).p;
  return {
    x,
    z,
    place: placeAt(world, x, z),
    landed: p.craft.read.landed,
    load: world.get(p.entity, Hold)?.crates ?? [],
  };
};

const supply: JobType = {
  make(world) {
    const { done, again } = world.state(Jobs);
    const l = again
      ? (LOADS.find((q) => q.id === again.data.kind) ?? LOADS[0])
      : LOADS[done.filter((d) => d.type === 'supply').length % LOADS.length]!;
    const to = 'sorrel';
    const kg = l.crates.reduce((n, c) => n + c.mass, 0);
    // People who trust you pay a little more.
    const pay = Math.round((l.pay * (1 + 0.25 * Math.max(0, standing(world, 'hands')))) / 5) * 5;
    const params = { count: l.crates.length, kg, place: world.define(PLACES, to).name, pay };
    return {
      client: 'hands',
      title: `supply.${l.id}.title`,
      brief: `supply.${l.id}.brief`,
      params,
      to,
      pay,
      bonus: l.bonus,
      facts: [
        { label: 'supply.fact.load', value: 'supply.fact.load.value', params },
        { label: 'supply.fact.to', value: 'supply.fact.to.value', params },
        { label: 'supply.fact.risk', value: 'supply.fact.risk.narrows', params },
      ],
      stage: 'load',
      data: {
        kind: l.id,
        from: HOME,
        load: l.crates,
        via: [
          { x: -560, z: 440 },
          { x: -90, z: 40 },
        ],
        passed: 0,
        crates: [],
        handed: [],
      },
    };
  },

  begin(world, job) {
    const d = data(job);
    d.crates = d.load.map((c) => addCrate(world, d.from, { ...c, to: job.to }));
  },

  step(world, job) {
    const d = data(job);
    const at = where(world);
    if (job.stage === 'load') {
      if (d.crates.every((c) => at.load.some((q) => q.id === c))) job.stage = 'fly';
      return undefined;
    }
    if (job.stage === 'fly') {
      const goal = world.define(PLACES, job.to);
      const left = (p: { x: number; z: number }): number => Math.hypot(goal.x - p.x, goal.z - p.z);
      // A turning point counts as passed when you reach it, or when you are past it some other way.
      const next = d.via[d.passed];
      if (next && (Math.hypot(next.x - at.x, next.z - at.z) < 170 || left(at) < left(next) - 60)) d.passed++;
      if (at.place === job.to && at.landed) job.stage = 'unload';
      return undefined;
    }
    if (at.place !== job.to || !at.landed) job.stage = 'fly';
    for (const c of depot(world, job.to))
      if (d.crates.includes(c.id) && c.to === job.to) {
        d.crates = d.crates.filter((id) => id !== c.id);
        d.handed.push(c.condition);
      }
    return d.crates.length === 0 ? 'done' : undefined;
  },

  objective(world, job) {
    const d = data(job);
    const at = where(world);
    const goal = world.define(PLACES, job.to);
    const p = playerCraft(world);
    const hold = p && world.get(p.entity, Hold);
    const step = hold?.moving?.progress ?? 0;
    const total = d.load.length;
    if (job.stage === 'load') {
      const from = world.define(PLACES, d.from);
      if (at.place !== d.from)
        return {
          text: 'supply.goal.back',
          params: { place: from.name },
          target: { ...spot(from), place: d.from },
        };
      const done = at.load.filter((c) => d.crates.includes(c.id)).length;
      return { text: 'supply.goal.load', params: { done, total }, progress: (done + step) / total };
    }
    if (job.stage === 'fly') {
      const next = d.via[d.passed];
      return {
        text: next ? 'supply.goal.river' : 'supply.goal.land',
        params: { place: goal.name },
        target: next ? { x: next.x, z: next.z } : { ...spot(goal), place: job.to },
      };
    }
    return {
      text: 'supply.goal.unload',
      params: { done: d.handed.length, total },
      progress: (d.handed.length + step) / total,
    };
  },

  slip(_world, job) {
    const { handed } = data(job);
    const state = handed.reduce((n, c) => n + c, 0) / Math.max(1, handed.length);
    const lines = [{ text: 'supply.slip.fee', amount: job.pay }];
    if (state >= 0.97) lines.push({ text: 'supply.slip.care', amount: job.bonus });
    else if (state < 0.85)
      lines.push({ text: 'supply.slip.broken', amount: -Math.round(job.pay * (0.9 - state) * 0.6) });
    return lines;
  },

  end(world, job) {
    const d = data(job);
    const mine = new Set(d.crates);
    world.state(Jobs);
    const left = depot(world, d.from);
    left.splice(0, left.length, ...left.filter((c) => !mine.has(c.id)));
    const p = playerCraft(world);
    const hold = p && world.get(p.entity, Hold);
    if (p && hold) {
      hold.crates = hold.crates.filter((c) => !mine.has(c.id));
      hold.moving = null;
      p.craft.load = hold.crates.reduce((n, c) => n + c.mass, 0);
    }
    // What was delivered is carried indoors before long.
    const there = depot(world, job.to);
    if (there.length > 6) there.splice(0, there.length - 6);
  },
};

const spot = (p: { x: number; z: number }): { x: number; z: number } => ({ x: p.x, z: p.z });

const near =
  (metres: number) =>
  (world: World): boolean => {
    const to = world.state(Jobs).active?.to;
    const at = playerAt(world);
    if (to === undefined || !at) return false;
    const goal = world.define(PLACES, to);
    return Math.hypot(goal.x - at.x, goal.z - at.z) < metres;
  };
const fast = (world: World): boolean => (playerCraft(world)?.craft.read.speed ?? 0) > 24;
const engineOff = (world: World): boolean => playerCraft(world)?.craft.engine === 'off';
const loaded = (_: World, e: { stage: string; before: string }): boolean =>
  e.before === 'load' && e.stage === 'fly';
const kg = (world: World): { kg: number } => ({ kg: playerCraft(world)?.craft.load ?? 0 });
const slipFirst = (world: World): boolean => world.state(Jobs).done.length === 1;

export default defineSim({
  id: 'supply',
  requires: ['jobs', 'cargo', 'larkspur', 'sorrel'],
  content: [
    JOB_TYPES.entry('supply', supply),
    SPEAKERS.entry('maren', {
      name: 'supply.maren.name',
      role: 'supply.maren.role',
      faction: 'hands',
      pitch: 1.12,
      pace: 0.92,
    }),
    remark('supply.intro', {
      on: 'player:ready',
      who: ['dagny', 'dagny', 'dagny'],
      when: [(_, e) => !e.again],
      after: 2,
    }),
    remark('supply.offer', {
      on: 'jobs:offered',
      who: 'dagny',
      ways: 3,
      when: [workedBefore],
      params: (_, e) => e.job.params,
    }),
    remark('supply.take.first', { on: 'jobs:accepted', who: 'dagny', when: [firstJob] }),
    remark('supply.loaded.first', {
      on: 'jobs:stage',
      who: 'dagny',
      when: [loaded, firstJob],
      params: kg,
    }),
    remark('supply.nag', {
      on: 'watch',
      who: 'dagny',
      when: [waited('load', 40), engineOff],
      every: 40,
    }),
    remark('supply.engine', {
      on: 'flight:engine',
      who: 'dagny',
      when: [(_, e) => e.state === 'running'],
      once: true,
      urgency: 'chat',
    }),
    remark('supply.up.first', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [working('fly'), firstJob],
      once: perJob,
    }),
    remark('supply.up', {
      on: 'flight:liftoff',
      who: 'dagny',
      ways: 2,
      when: [working('fly')],
      once: perJob,
    }),
    remark('supply.bridge', {
      on: 'landmark:in',
      who: 'dagny',
      when: [(_, e) => e.id === 'six-arch'],
      once: true,
    }),
    remark('supply.guns', {
      on: 'landmark:out',
      who: 'dagny',
      when: [(_, e) => e.id === 'six-arch'],
      once: true,
      urgency: 'chat',
    }),
    remark('supply.near.first', {
      on: 'watch',
      who: 'dagny',
      when: [working('fly'), near(1150), firstJob],
      once: perJob,
    }),
    remark('supply.near', {
      on: 'watch',
      who: 'dagny',
      when: [working('fly'), near(1150), workedBefore],
      once: perJob,
    }),
    remark('supply.slow.first', {
      on: 'watch',
      who: 'dagny',
      when: [working('fly'), near(420), fast, firstJob],
      once: perJob,
    }),
    remark('supply.slow', {
      on: 'watch',
      who: 'dagny',
      when: [working('fly'), near(420), fast, workedBefore],
      once: perJob,
    }),
    remark('supply.hello.first', {
      on: 'cargo:moving',
      who: 'maren',
      when: [working('unload'), (_, e) => e.way === 'out', firstJob],
      once: perJob,
    }),
    remark('supply.hello', {
      on: 'cargo:moving',
      who: 'maren',
      ways: 3,
      when: [working('unload'), (_, e) => e.way === 'out'],
      once: perJob,
    }),
    remark('supply.thanks.first', { on: 'jobs:paid', who: 'maren', when: [slipFirst] }),
    remark('supply.thanks', { on: 'jobs:paid', who: 'maren', ways: 3 }),
    remark('supply.paid.first', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [slipFirst, () => true],
      after: 1,
      params: (_, e) => ({ total: e.slip.total }),
    }),
    remark('supply.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      ways: 3,
      after: 1,
      params: (_, e) => ({ total: e.slip.total }),
    }),
    remark('supply.paid.poor', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.total < e.slip.job.pay],
      after: 1,
      params: (_, e) => ({ total: e.slip.total }),
    }),
  ],
});
