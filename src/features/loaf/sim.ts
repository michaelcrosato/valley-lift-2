import { defineSim, quatToHeading, type GameEvents, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import '#features/bakery/api.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { idle, workedBefore } from '#features/jobs/api.ts';
import { findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt } from '#features/places/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { atDoor, bread, Loaf, waiting, WARM } from './api.ts';
import { BY, catchUp, far, GIVER, give, passOn, shut, take, TAKER } from './steps.ts';

/**
 * Somebody at the door is looked at from beside the nose, once they are this near to the machine, metres. The camera needs
 * a few seconds to get there.
 */
const SEEN = 16;
const FROM = { x: 2.7, z: -4.6 };
/** Seconds after which she asks whether you are coming down at all. */
const ASKS = 14;
/** Nobody eats bread that is so many hours old without saying something about it. */
const OLD = 13;

type Taken = GameEvents['loaf:taken'];
const warm = (_: World, e: Taken): boolean => e.hours < WARM;
const cold = (_: World, e: Taken): boolean => e.hours >= WARM;

/** Hedda has a loaf put aside for the voice on the radio, and it is warm when you get it. */
export default defineSim({
  id: 'loaf',
  requires: [
    'bakery',
    'cargo',
    'clock',
    'flight',
    'jobs',
    'larkspur',
    'net',
    'outfit',
    'people',
    'physics',
    'places',
    'talk',
  ],
  states: [Loaf],
  content: [
    SIGHTS.entry('loaf', (world, craft) => {
      const s = world.state(Loaf);
      const p = [GIVER, TAKER].map((who) => findPerson(world, who)).find((q) => q?.busy === BY);
      const body = world.need(craft, Body);
      if (!p || !atDoor(s, world.time) || far(p, body.p) > SEEN) return undefined;
      const craftAt = { x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) };
      return { x: p.x, z: p.z, from: fromSite(craftAt, FROM.x * s.side, FROM.z), rare: true };
    }),

    remark('loaf.comes', {
      on: 'loaf:comes',
      who: 'tilda',
      when: [unsaid('loaf.comes')],
      once: true,
      urgency: 'now',
    }),
    remark('loaf.comes.again', { on: 'loaf:comes', who: 'tilda', ways: 5, urgency: 'now' }),
    // You are up there, and she is down there.
    remark('loaf.waits', { on: 'watch', who: 'tilda', ways: 4, when: [waiting(ASKS)], every: 900 }),
    remark('loaf.given', {
      on: 'loaf:given',
      who: 'tilda',
      when: [unsaid('loaf.given')],
      once: true,
      after: 0.4,
    }),
    remark('loaf.given.again', { on: 'loaf:given', who: 'tilda', ways: 4, after: 0.4 }),
    remark('loaf.missed', { on: 'loaf:missed', who: 'tilda', every: 600 }),

    remark('loaf.warm', {
      on: 'loaf:taken',
      who: 'dagny',
      when: [warm, unsaid('loaf.warm')],
      once: true,
      after: 0.6,
    }),
    remark('loaf.warm.again', { on: 'loaf:taken', who: 'dagny', ways: 4, when: [warm], after: 0.6 }),
    remark('loaf.cold', {
      on: 'loaf:taken',
      who: 'dagny',
      when: [cold, unsaid('loaf.cold'), unsaid('loaf.warm')],
      once: true,
      after: 0.6,
    }),
    remark('loaf.cold.again', { on: 'loaf:taken', who: 'dagny', ways: 4, when: [cold], after: 0.6 }),
    remark('loaf.old', {
      on: 'loaf:taken',
      who: 'dagny',
      when: [cold, (_, e) => e.hours > OLD, unsaid('loaf.old')],
      every: 900,
      after: 0.6,
    }),
    // The whole valley is told, once for each.
    remark('loaf.told.warm', {
      on: 'loaf:set',
      who: ['dagny', 'tilda'],
      when: [(_, e) => e.hours < WARM],
      once: true,
      after: 1.5,
    }),
    remark('loaf.told.cold', {
      on: 'loaf:set',
      who: ['dagny', 'tilda', 'dagny'],
      when: [(_, e) => e.hours >= WARM, unsaid('loaf.told.warm')],
      once: true,
      after: 1.5,
    }),
    remark('loaf.lost', { on: 'loaf:lost', who: 'dagny', every: 300, after: 12 }),
    // Instead of telling you once more that there is nothing to do.
    remark('loaf.free', {
      on: 'watch',
      who: 'dagny',
      when: [bread, said('dagny.free', 60), idle, workedBefore, (world) => playerAt(world)?.place === HOME],
      once: true,
      urgency: 'chat',
    }),
  ],
  systems: [
    {
      id: 'loaf.goes',
      phase: 'decide',
      every: 0.1,
      run(world) {
        const s = world.state(Loaf);
        give(world, s);
        take(world, s);
        shut(world, s);
      },
    },
  ],
  on: {
    'bakery:sold'({ who }, world) {
      if (who === GIVER) passOn(world, world.state(Loaf));
    },
    'clock:passed'(_, world) {
      catchUp(world, world.state(Loaf));
    },
  },
});
