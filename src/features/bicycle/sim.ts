import { defineSim, type World } from '#kernel/index.ts';
import '#features/casper/api.ts';
import { mine } from '#features/flight/api.ts';
import '#features/clock/api.ts';
import { finished, GIVEN, JOB_TYPES, perJob, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { bankAt, COPING, toBridge } from '#features/narrows/api.ts';
import { ROUND } from '#features/people/api.ts';
import { LANDINGS, playerAt } from '#features/places/api.ts';
import '#features/player/api.ts';
import { remark, said, SILENCES } from '#features/talk/api.ts';
import { Bicycle, BICYCLE } from './api.ts';
import { bicycleJob, PERCH } from './job.ts';
import { HE, hands, perched, SHE, strapped, tidy, work } from './work.ts';

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === BICYCLE;
const on = workingOn(BICYCLE);
const flying = workingOn(BICYCLE, 'fly');
/** It has not been handed over. */
const under = (world: World): boolean => on(world) && !workingOn(BICYCLE, GIVEN)(world);

/** Where you are from where she wants you: to her left and right along the wall, away from the wall, and up. */
const off = (
  world: World,
): { readonly along: number; readonly out: number; readonly up: number } | undefined => {
  const you = playerAt(world);
  if (!you || world.state(Bicycle).hers.does !== 'stands' || perched(world)) return undefined;
  const [at, to] = [toBridge(you.x, you.z), toBridge(PERCH.x, PERCH.z)];
  return { along: at.z - to.z, out: at.x - to.x, up: you.y - COPING.y - 1.74 };
};
/** She sees how you are placed, and there is something to say about it. */
const placed =
  (test: (at: NonNullable<ReturnType<typeof off>>) => boolean) =>
  (world: World): boolean => {
    const at = off(world);
    return at !== undefined && Math.hypot(at.along, at.out) < 11 && Math.abs(at.up) < 8 && test(at);
  };
/** Seconds between one thing she tells you and the same again. */
const AGAIN = 7;

/**
 * A bicycle for Casper's sister. It rides on the step of the helicopter, on the left, and nobody can land where she is: so
 * the left skid rests on the wall of her bridge, with nothing but the river under the other one, until she has it.
 */
export default defineSim({
  id: 'bicycle',
  requires: [
    ...['casper', 'flight', 'jobs', 'people', 'narrows', 'net', 'talk', 'clock', 'places', 'ground'],
    ...['physics', 'weather', 'factions', 'landmarks', 'sorrel', 'larkspur', 'player', 'haul'],
  ],
  states: [Bicycle],
  systems: [
    {
      id: 'bicycle.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        work(world, under(world));
      },
    },
    { id: 'bicycle.hands', phase: 'react', after: ['people.walk'], run: hands },
    {
      id: 'bicycle.tidy',
      phase: 'story',
      every: 2,
      run(world) {
        tidy(world, on(world));
      },
    },
  ],
  on: {
    'flight:crash'({ craft }, world) {
      const s = world.state(Bicycle);
      if (playerAt(world)?.entity !== craft || s.broken || !strapped(s)) return;
      s.broken = true;
      s.lost++;
    },
    // By the time you open your eyes he has begun to look for parts again.
    'player:ready'({ again }, world) {
      if (again && world.state(Bicycle).broken) tidy(world, false);
    },
  },
  content: [
    JOB_TYPES.entry('bicycle', bicycleJob),
    // Nobody walks through it.
    ROUND.entry('bicycle', (world) => {
      const s = world.state(Bicycle);
      return s.stood && (s.at === 'stands' || s.at === 'down') ? [{ ...s.stood, wide: 0.3, long: 1.5 }] : [];
    }),
    LANDINGS.entry('bicycle-wall', {
      name: 'narrows.bridge',
      radius: 0.8,
      perch: -1,
      where: () => PERCH,
      when: (world) => flying(world) || workingOn(BICYCLE, 'hold')(world),
    }),
    // She has something to say about where you put your feet, and none of it is about soup.
    SILENCES.entry('bicycle-ylva', { who: SHE, when: under, but: 'bicycle.' }),

    remark('bicycle.offer', {
      on: 'jobs:offered',
      who: ['dagny', HE, 'dagny'],
      when: [about],
      once: true,
    }),
    remark('bicycle.offer.again', {
      on: 'jobs:offered',
      who: HE,
      when: [about, said('bicycle.offer', 60)],
    }),
    remark('bicycle.offer.broken', {
      on: 'jobs:offered',
      who: HE,
      when: [about, said('bicycle.offer'), (world) => world.state(Bicycle).lost > 0],
      once: (world) => world.state(Bicycle).lost,
    }),
    remark('bicycle.withdrawn', {
      on: 'jobs:withdrawn',
      who: 'dagny',
      when: [about, said('bicycle.offer')],
    }),
    remark('bicycle.take', { on: 'jobs:accepted', who: HE, when: [about], once: true, hush: true }),
    remark('bicycle.here', {
      on: 'flight:touchdown',
      who: 'tilda',
      when: [mine, workingOn(BICYCLE, 'fetch'), (world) => playerAt(world)?.place === 'sorrel'],
      once: true,
      after: 1,
    }),
    remark('bicycle.on', { on: 'bicycle:up', who: HE, when: [on], once: perJob, after: 0.4 }),
    remark('bicycle.up', {
      on: 'flight:liftoff',
      who: 'tilda',
      when: [mine, flying, (world) => strapped(world.state(Bicycle)), () => true],
      once: true,
      after: 2,
    }),
    remark('bicycle.why', {
      on: 'watch',
      who: 'dagny',
      when: [flying, said('bicycle.up', 9)],
      once: true,
      urgency: 'chat',
    }),
    remark('bicycle.seen', {
      on: 'landmark:in',
      who: SHE,
      when: [(_, e) => e.id === 'six-arch', flying, () => true, () => true],
      once: true,
    }),
    remark('bicycle.come', {
      on: 'watch',
      who: SHE,
      when: [flying, (world) => world.state(Bicycle).hers.does === 'stands', said('bicycle.seen', 6)],
      once: perJob,
    }),
    remark('bicycle.guide.near', {
      on: 'watch',
      who: SHE,
      when: [flying, placed(({ out, up }) => out < -0.75 && up < 2.5)],
      every: AGAIN,
      urgency: 'now',
    }),
    remark('bicycle.guide.left', {
      on: 'watch',
      who: SHE,
      ways: 2,
      when: [flying, placed(({ out, up }) => out > 1.1 && up < 4)],
      every: AGAIN,
    }),
    remark('bicycle.guide.on', {
      on: 'watch',
      who: SHE,
      when: [flying, placed(({ along, out }) => along > 1.5 && Math.abs(out) < 1.1)],
      every: AGAIN,
    }),
    remark('bicycle.guide.back', {
      on: 'watch',
      who: SHE,
      when: [flying, placed(({ along, out }) => along < -1.5 && Math.abs(out) < 1.1)],
      every: AGAIN,
    }),
    remark('bicycle.guide.down', {
      on: 'watch',
      who: SHE,
      ways: 2,
      when: [
        flying,
        placed(({ along, out, up }) => Math.abs(along) < 1.5 && Math.abs(out) < 1.1 && up > 0.5),
      ],
      every: AGAIN,
    }),
    remark('bicycle.perched', {
      on: 'bicycle:perched',
      who: SHE,
      when: [(_, e) => e.goes === 1],
      once: perJob,
      urgency: 'now',
    }),
    remark('bicycle.perched.again', { on: 'bicycle:perched', who: SHE, every: 6, urgency: 'now' }),
    remark('bicycle.strap', { on: 'bicycle:strap', who: SHE, once: perJob }),
    remark('bicycle.off', { on: 'bicycle:off', who: SHE, ways: 2, urgency: 'now' }),
    remark('bicycle.wrong', { on: 'bicycle:wrong', who: SHE, when: [under], every: 8, urgency: 'now' }),
    // There is a reason why nobody has parked anything there.
    remark('bicycle.road', {
      on: 'flight:touchdown',
      who: SHE,
      when: [
        mine,
        under,
        (world) => {
          const you = playerAt(world);
          return you !== undefined && bankAt(you) === 'hers' && !perched(world);
        },
      ],
      every: 20,
      after: 0.6,
      urgency: 'now',
    }),
    remark('bicycle.given', { on: 'bicycle:given', who: SHE, urgency: 'now' }),
    remark('bicycle.bell', {
      on: 'bicycle:bell',
      who: ['tilda', HE, SHE],
      once: true,
      after: 1.6,
    }),
    remark('bicycle.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.job.about === BICYCLE, () => true, () => true],
    }),
    remark('bicycle.rides', {
      on: 'landmark:in',
      who: SHE,
      when: [(_, e) => e.id === 'gorge', finished(BICYCLE), said('bicycle.bell', 300)],
      once: true,
    }),
    remark('bicycle.crash', {
      on: 'jobs:failed',
      who: HE,
      when: [about, (_, e) => e.why !== 'dropped', (world) => world.state(Bicycle).broken],
      after: 6,
    }),
    remark('bicycle.dropped', {
      on: 'jobs:failed',
      who: 'dagny',
      when: [about, (_, e) => e.why === 'dropped', () => true],
    }),
  ],
});
