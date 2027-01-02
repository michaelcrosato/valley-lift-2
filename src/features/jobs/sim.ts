import { defineSim, type World } from '#kernel/index.ts';
import { hoursAt, rushing } from '#features/clock/api.ts';
import { remember, standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { book, HOME } from '#features/outfit/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt } from '#features/places/api.ts';
import { GIVEN, JOB_TYPES, Jobs, type Job, type JobsData, type JobType, type Pressing } from './api.ts';

/** Seconds on the ground at home before anybody comes to you with something new. */
const BREATHER = 6;

/** At home on the pad, with nothing else on. */
const free = (world: World): boolean => {
  const p = playerCraft(world);
  if (!p || p.craft.wrecked || !p.craft.read.landed || p.craft.read.landedFor < BREATHER) return false;
  const at = world.need(p.entity, Body).p;
  return placeAt(world, at.x, at.z) === HOME;
};

const pay = (world: World, job: Job): void => {
  const s = world.state(Jobs);
  const lines = world.define(JOB_TYPES, job.type).slip(world, job);
  const total = lines.reduce((n, l) => n + l.amount, 0);
  const before = standing(world, job.client);
  book(world, total, 'outfit.ledger.job', { job: job.title });
  remember(world, job.client, 'jobs.deed.delivered', 0.05 + (total >= job.pay ? 0.03 : 0), job.params);
  s.slip = { job, lines, total, standing: standing(world, job.client) - before };
  const { id, type, about, client, to } = job;
  s.done.push({ id, type, about, client, to, total, time: world.time, hour: hoursAt(world) });
  world.emit('jobs:paid', { slip: s.slip });
};

const over = (world: World, how: 'crash' | 'dropped' | 'lost' | 'done'): void => {
  const s = world.state(Jobs);
  const job = s.active;
  if (!job) return;
  const why = job.stage === GIVEN ? 'done' : how;
  s.active = null;
  s.quietUntil = world.time + (why === 'done' ? 6 : 9);
  world.define(JOB_TYPES, job.type).end?.(world, job);
  if (why === 'done') pay(world, job);
  else {
    // It still needs doing, whoever dropped it.
    s.again = job;
    if (why === 'dropped') remember(world, job.client, 'jobs.deed.dropped', -0.04, job.params);
    world.emit('jobs:failed', { job, why });
  }
};

const run = (world: World): void => {
  const s = world.state(Jobs);
  const job = s.active;
  if (job) {
    const type = world.define(JOB_TYPES, job.type);
    const before = job.stage;
    const end = type.step(world, job);
    if (job.stage !== before) {
      job.since = world.time;
      world.emit('jobs:stage', { job, stage: job.stage, before });
    }
    if (end === 'done') over(world, 'done');
    else if (end === 'failed') over(world, 'lost');
    return;
  }
  // Nobody comes with anything new, or takes it back, while you sleep.
  if (rushing(world)) return;
  const open = s.offer ?? s.coming;
  if (open && world.define(JOB_TYPES, open.type).stands?.(world, open) === false) {
    const offered = open === s.offer;
    s.offer = null;
    s.coming = null;
    world.define(JOB_TYPES, open.type).end?.(world, open);
    world.emit('jobs:withdrawn', { job: open, offered });
    return;
  }
  if (open && !s.aside && presses(world, open)) {
    s.aside = open;
    s.offer = null;
    s.coming = null;
  }
  if (!s.offer && !s.coming && playerCraft(world)?.craft.wrecked === false) s.coming = makeNext(world, s);
  if (!s.coming || s.slip || world.time < s.quietUntil || !free(world)) return;
  s.offer = s.coming;
  s.coming = null;
  world.define(JOB_TYPES, s.offer.type).offered?.(world, s.offer);
  world.emit('jobs:offered', { job: s.offer });
};

/** Everything that cannot wait, and first what can wait the least. */
const pressing = (world: World): (Pressing & { readonly type: string })[] =>
  [...world.content(JOB_TYPES)]
    .flatMap(([type, t]) => (t.presses?.(world) ?? []).map((p) => ({ ...p, type })))
    .sort((a, b) => a.hours - b.hours);

/** Whether something has come up that can wait even less than this job. */
const presses = (world: World, but: Job): boolean => {
  const all = pressing(world);
  const own = all.find((p) => p.type === but.type && p.about === but.about);
  return (all[0]?.hours ?? Infinity) < (own?.hours ?? Infinity);
};

/** Every type of job: those with something that cannot wait, the one that went wrong last, and then the others. */
const inOrder = (world: World, s: JobsData): (readonly [type: string, t: JobType])[] => {
  const all = [...world.content(JOB_TYPES)];
  const first = [...pressing(world).map((p) => p.type), ...(s.again ? [s.again.type] : [])];
  const at = (type: string): number => (first.includes(type) ? first.indexOf(type) : first.length);
  return all.sort(([a], [b]) => at(a) - at(b));
};

/** The next job there is, with everything it needs in its place. */
const makeNext = (world: World, s: JobsData): Job | null => {
  if (s.aside && !presses(world, s.aside)) {
    const job = s.aside;
    s.aside = null;
    return job;
  }
  for (const [type, t] of inOrder(world, s)) {
    const made = t.make(world);
    if (!made) continue;
    const job = { ...made, id: s.next++, type, since: world.time };
    if (s.again?.type === type) s.again = null;
    t.prepare?.(world, job);
    return job;
  }
  return null;
};

/** Forgets every job whose kind has gone out of the game since it was saved. Another one will come up. */
const forget = (world: World): void => {
  const s = world.state(Jobs);
  for (const which of ['active', 'offer', 'coming', 'aside', 'again'] as const) {
    const job = s[which];
    const type = job && world.content(JOB_TYPES).get(job.type);
    if (!job || (type && type.knows?.(world, job) !== false)) continue;
    s[which] = null;
    if (which !== 'again') type?.end?.(world, job);
  }
};

export default defineSim({
  id: 'jobs',
  requires: ['factions', 'outfit', 'flight', 'places', 'clock'],
  states: [Jobs],
  milestones: ['jobs:accepted', 'jobs:paid', 'jobs:failed'],
  systems: [{ id: 'jobs.run', phase: 'story', every: 0.1, run }],
  resume: forget,
  commands: {
    'jobs:accept'(_, world) {
      const s = world.state(Jobs);
      if (!s.offer || s.active) return;
      const job = s.offer;
      s.offer = null;
      s.active = job;
      job.since = world.time;
      world.define(JOB_TYPES, job.type).begin?.(world, job);
      world.emit('jobs:accepted', { job });
    },
    'jobs:drop'(_, world) {
      over(world, 'dropped');
    },
    'jobs:read'(_, world) {
      world.state(Jobs).slip = null;
    },
  },
  on: {
    'flight:crash'({ craft }, world) {
      if (playerCraft(world)?.entity !== craft) return;
      const s = world.state(Jobs);
      over(world, 'crash');
      // What had been got ready for the next one may have been aboard.
      const next = s.offer ?? s.coming;
      if (!next) return;
      s.offer = null;
      s.coming = null;
      s.again = next;
      world.define(JOB_TYPES, next.type).end?.(world, next);
    },
  },
});
