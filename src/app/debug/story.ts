import type { Simulation } from '#kernel/index.ts';
import { JOB_TYPES, Jobs } from '#features/jobs/api.ts';
import { joinNet } from '#features/net/api.ts';
import { findPerson, sendHome } from '#features/people/api.ts';
import { Talk } from '#features/talk/api.ts';
import { Wire } from '#features/wire/api.ts';

/** What has been said by then, as far as it is only said once. */
const HEARD = [
  ...[
    'intro',
    'offer',
    'take',
    'loaded',
    'up',
    'fear',
    'bridge',
    'near',
    'down',
    'out',
    'paid',
    'net',
    'home',
  ].map((w) => `emil.${w}`),
  ...['sign', 'hello', 'mother', 'hat', 'goodnight'].map((w) => `narrows.${w}`),
  ...['dagny.slow', 'sorrel.near', 'sorrel.flour.thanks', 'sorrel.pump.thanks'],
];

/**
 * Puts a new game where the story has got to when Sorrel has its radio and a few jobs are done, at this hour of the day, so
 * that tests and pictures need not play that far. `said` are remarks that have been heard by then.
 */
export const storySoFar = (
  sim: Simulation,
  hour: number,
  done: readonly string[] = ['emil.radio', 'sorrel.flour', 'sorrel.pump'],
  said: readonly string[] = HEARD,
): void => {
  const { world } = sim;
  const jobs = world.state(Jobs);
  // The first job has been got ready already, and that was long ago.
  for (const at of ['coming', 'offer', 'aside'] as const) {
    const job = jobs[at];
    if (job) world.define(JOB_TYPES, job.type).end?.(world, job);
    jobs[at] = null;
  }
  for (const about of done)
    jobs.done.push({
      id: jobs.next++,
      type: 'haul',
      about,
      client: 'sorrel',
      to: 'sorrel',
      total: 400,
      time: 0,
    });
  const emil = findPerson(world, 'emil');
  if (emil && done.includes('emil.radio')) {
    emil.lives = { place: 'sorrel', home: 'shop', meet: 'pad-left' };
    emil.holds = null;
    sendHome(world, emil);
    joinNet(world, 'sorrel');
  }
  if (world.hasState(Wire) && done.includes('sorrel.pump')) world.state(Wire).pumped = 0;
  const talk = world.state(Talk);
  talk.later = [];
  for (const id of said) talk.told[id] = { at: world.time };
  sim.send('clock:pass', { until: hour });
};
