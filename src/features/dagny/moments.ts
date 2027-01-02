import type { ContentEntry } from '#kernel/index.ts';
import { between } from '#features/clock/api.ts';
import { mine } from '#features/flight/api.ts';
import { foggy } from '#features/fog/api.ts';
import { idle, nothingOn, workedBefore } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { rainy } from '#features/showers/api.ts';
import { remark } from '#features/talk/api.ts';
import { atHome, craft, flew, FREE, HOMES, jobs, notYet } from './when.ts';

/** Long enough that nobody hears the same twice on one day, seconds. */
const ONCE_A_DAY = 4400;
const wet = rainy(HOME, 0.3);

/** What she says all the time, on a day that is not like the others: in the rain, in the dark, or with a lot of money. */
export const moments: readonly ContentEntry[] = [
  ...(
    [
      ['dagny.home.rain', 2, wet],
      ['dagny.home.dark', 3, between(18.2, 21.5)],
      ['dagny.home.fog', 2, foggy],
    ] as const
  ).map(([id, ways, now]) =>
    remark(id, {
      on: 'flight:touchdown',
      who: 'dagny',
      ways,
      when: [mine, flew, atHome, idle, workedBefore, notYet(...HOMES), now],
      once: jobs,
      every: ONCE_A_DAY,
      after: 1.2,
    }),
  ),
  ...(
    [
      ['dagny.take.early', 2, between(5, 7.6)],
      ['dagny.take.late', 2, between(15.9, 17.6)],
    ] as const
  ).map(([id, ways, now]) =>
    remark(id, { on: 'jobs:accepted', who: 'dagny', ways, when: [now], every: ONCE_A_DAY }),
  ),
  remark('dagny.paid.well', {
    on: 'jobs:paid',
    who: 'dagny',
    ways: 2,
    when: [(_, e) => e.slip.total >= 650],
    every: ONCE_A_DAY,
    after: 1,
    params: (_, e) => ({ total: e.slip.total }),
  }),
  ...(
    [
      ['dagny.free.rain', 2, wet],
      ['dagny.free.evening', 3, between(18, 21)],
    ] as const
  ).map(([id, ways, now]) =>
    remark(id, {
      on: 'watch',
      who: 'dagny',
      ways,
      when: [
        ...[atHome, nothingOn, craft((c) => c.read.landed && c.read.landedFor > 13), workedBefore],
        ...[between(5, 21), notYet(...FREE), now],
      ],
      once: jobs,
      every: ONCE_A_DAY,
      urgency: 'chat',
    }),
  ),
];
