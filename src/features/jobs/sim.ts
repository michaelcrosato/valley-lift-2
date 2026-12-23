import { defineSim, type World } from '#kernel/index.ts';
import { remember, standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { book, HOME } from '#features/outfit/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt } from '#features/places/api.ts';
import { JOB_TYPES, Jobs, type Job } from './api.ts';

/** At home on the pad, with nothing else on. */
const free = (world: World): boolean => {
  const p = playerCraft(world);
  if (!p || p.craft.wrecked || !p.craft.read.landed) return false;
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
  s.done.push({ id: job.id, type: job.type, client: job.client, to: job.to, total, time: world.time });
  world.emit('jobs:paid', { slip: s.slip });
};

const over = (world: World, why: 'crash' | 'dropped' | 'done'): void => {
  const s = world.state(Jobs);
  const job = s.active;
  if (!job) return;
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
    if (job.stage !== before) world.emit('jobs:stage', { job, stage: job.stage, before });
    if (end === 'done') over(world, 'done');
    else if (end === 'failed') over(world, 'crash');
    return;
  }
  if (s.offer || s.slip || world.time < s.quietUntil || !free(world)) return;
  const id = s.next;
  const again = s.again;
  const types = [...world.content(JOB_TYPES).values()];
  const made = again
    ? world.define(JOB_TYPES, again.type).make(world, id)
    : types.map((t) => t.make(world, id)).find((j) => j !== undefined);
  if (!made) return;
  s.next++;
  s.again = null;
  s.offer = made;
  world.emit('jobs:offered', { job: made });
};

export default defineSim({
  id: 'jobs',
  requires: ['factions', 'outfit', 'flight', 'places'],
  states: [Jobs],
  milestones: ['jobs:accepted', 'jobs:paid', 'jobs:failed'],
  systems: [{ id: 'jobs.run', phase: 'story', every: 0.1, run }],
  commands: {
    'jobs:accept'(_, world) {
      const s = world.state(Jobs);
      if (!s.offer || s.active) return;
      const job = s.offer;
      s.offer = null;
      s.active = job;
      world.define(JOB_TYPES, job.type).begin(world, job);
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
      if (playerCraft(world)?.entity === craft) over(world, 'crash');
    },
  },
});
