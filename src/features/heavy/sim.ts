import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { Hold } from '#features/cargo/api.ts';
import { between } from '#features/clock/api.ts';
import { mine, playerCraft, type CraftData } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { finished, hoursSince, perJob, workingOn } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { goalOf, playerAt } from '#features/places/api.ts';
import { inStock } from '#features/stock/api.ts';
import { remark, unsaid } from '#features/talk/api.ts';
import { Heavy, HEAVY, heavy, SACKS } from './api.ts';
import { getUp, rest, sight } from './oleg.ts';
import { ahead, facing, FLIES, leaving, OUT, sags, watch } from './way.ts';

const TOWN = 'sorrel';
/**
 * Kilograms in one crate. Three of them and the usual fuel are what the book allows. With the fourth it stops climbing seven
 * metres up, whatever the wind does, and still gets away with a run-up. Fifty kilos less, and one only has to wait.
 */
const CRATE = 440;
/** Oleg asks again when there is less than this left for him to bake with, kg, and not sooner than so many hours later. */
const LEAST = 330;
const AGAIN = 40;

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === HEAVY;
const paid = (_: World, e: GameEvents['jobs:paid']): boolean => e.slip.job.about === HEAVY;
const flying = workingOn(HEAVY, 'fly');
const [morning, afternoon] = [between(7.6, 11.4), between(12.7, 16.3)];

/** Twice as hard as it slows down when one lets go, m/s2. */
const BRAKES = 3.3;

/** Nobody comes in with that when they cannot see where, and nobody waits up for it. */
const wanted = (world: World): boolean =>
  onNet(TOWN)(world) &&
  finished('sorrel.pump')(world) &&
  hoursSince(world, 'sorrel.flour') > 18 &&
  (!finished(HEAVY)(world) || (inStock(world, TOWN, 'flour') < LEAST && hoursSince(world, HEAVY) > AGAIN)) &&
  (morning(world) || afternoon(world)) &&
  ![TOWN, HOME].some((place) => blind(world, place));

/** Something about the helicopter while it is in the air with too much in it. */
const aloft =
  (is: (c: CraftData) => boolean) =>
  (world: World): boolean => {
    const c = playerCraft(world)?.craft;
    return c !== undefined && heavy(world) && !c.read.landed && is(c);
  };
const near =
  (metres: number) =>
  (world: World): boolean => {
    const you = playerAt(world);
    const { x, z } = goalOf(world, TOWN);
    return you !== undefined && Math.hypot(x - you.x, z - you.z) < metres;
  };
/** It will be over the pad and past it before it has stopped, unless somebody pulls the nose up now. */
const tooFast = (world: World): boolean => {
  const c = playerCraft(world)?.craft;
  return c !== undefined && heavy(world) && near(c.read.speed ** 2 / BRAKES)(world);
};
/** It hangs there with the lever up, and gets no higher. */
const stuck = aloft((c) => c.read.airborneFor > 6 && c.read.speed < 5 && c.stick.climb > 0.4);
const inSorrel = (world: World): boolean => playerAt(world)?.place === TOWN;
type Touchdown = GameEvents['flight:touchdown'];
const grade =
  (...these: readonly Touchdown['grade'][]) =>
  (_: World, e: Touchdown): boolean =>
    these.includes(e.grade);
/** Not one of the sacks has burst. */
const whole = (world: World, { craft }: Touchdown): boolean =>
  world.need(craft, Hold).crates.every((c) => c.condition === 1);

/**
 * Nearly eighteen hundred kilos of flour. The Heron cannot hold that up by itself: it hangs on the cushion of air over the
 * ground, needs a run-up over the meadow before it climbs, and comes down again wherever it stops.
 */
export default defineSim({
  id: 'heavy',
  requires: [
    ...['cargo', 'clock', 'flight', 'fog', 'ground', 'haul', 'jobs', 'net', 'outfit', 'people', 'physics'],
    ...['places', 'stock', 'talk', 'dagny', 'larkspur', 'narrows', 'sorrel'],
  ],
  states: [Heavy],
  systems: [
    { id: 'heavy.watch', phase: 'story', every: 0.25, run: watch },
    { id: 'heavy.rest', phase: 'decide', run: rest },
  ],
  on: {
    'jobs:paid'({ slip }, world) {
      if (slip.job.about === HEAVY) world.state(Heavy).rests = { at: 'waits', since: world.time };
    },
    'clock:passed'(_, world) {
      if (world.state(Heavy).rests) getUp(world);
    },
  },
  content: [
    SIGHTS.entry('heavy', sight),
    HAULS.entry(HEAVY, {
      client: TOWN,
      asks: 'sorrel.oleg.name',
      to: TOWN,
      crates: Array.from({ length: 4 }, () => ({ kind: 'flour', look: SACKS, mass: CRATE, fragile: 0.15 })),
      via: ['gorge', 'six-arch'],
      pay: 520,
      bonus: 80,
      risk: 'heavy.flour.risk',
      goal(world, stage) {
        if (stage !== 'fly') return undefined;
        if (leaving(world)) return { text: 'heavy.goal.out', target: OUT };
        return sags(world) && !near(400)(world) ? { text: 'heavy.goal.speed' } : undefined;
      },
      when: wanted,
    }),

    remark('heavy.call', { on: 'jobs:offered', who: ['tilda', 'dagny'], when: [about], once: true }),
    remark('heavy.call.again', { on: 'jobs:offered', who: 'tilda', ways: 2, when: [about] }),
    remark('heavy.take', { on: 'jobs:accepted', who: 'dagny', when: [about], once: true }),
    remark('heavy.take.again', { on: 'jobs:accepted', who: 'dagny', ways: 2, when: [about] }),

    // She has done this before, and she can see you from her table.
    remark('heavy.loaded', {
      on: 'jobs:stage',
      who: 'dagny',
      when: [about, (_, e) => e.before === 'load' && e.stage === 'fly'],
      once: true,
    }),
    remark('heavy.loaded.again', {
      on: 'jobs:stage',
      who: 'dagny',
      ways: 2,
      when: [about, (_, e) => e.before === 'load' && e.stage === 'fly'],
    }),
    remark('heavy.lifts', {
      on: 'flight:liftoff',
      who: 'dagny',
      ways: 2,
      when: [mine, flying, leaving],
      once: perJob,
      urgency: 'chat',
    }),
    // Said while it is being done right, and only then.
    remark('heavy.up', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      when: [
        flying,
        leaving,
        aloft((c) => c.read.speed > 4 && c.read.speed < FLIES && c.read.height < 9),
        (world) => ahead(world) === undefined && !facing(world),
      ],
      once: perJob,
      urgency: 'chat',
    }),
    remark('heavy.stuck', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      when: [flying, stuck, (world) => !near(400)(world)],
      urgency: 'now',
      every: 24,
    }),
    remark('heavy.stuck.turn', {
      on: 'watch',
      who: 'dagny',
      when: [flying, stuck, leaving, facing],
      urgency: 'now',
      every: 24,
    }),
    // Whoever stops up there to look round comes down again.
    remark('heavy.stops', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      when: [
        flying,
        (world) => !near(700)(world),
        aloft((c) => c.read.height > 16 && c.read.speed < 9 && c.read.climb < 0.5),
      ],
      urgency: 'now',
      every: 30,
    }),
    remark('heavy.trees', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      when: [flying, (world) => ahead(world) === 'tree'],
      urgency: 'now',
      every: 16,
    }),
    remark('heavy.mast', {
      on: 'watch',
      who: 'dagny',
      when: [flying, (world) => ['prop', 'building'].includes(ahead(world) ?? '')],
      urgency: 'now',
      every: 16,
    }),
    remark('heavy.flies', {
      on: 'watch',
      who: 'dagny',
      ways: 3,
      when: [flying, aloft((c) => c.read.speed > FLIES && c.read.climb > 2 && c.read.height > 13)],
      once: perJob,
    }),
    // Before Tilda says that she can hear you.
    remark('heavy.slow', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      when: [flying, near(1350), aloft((c) => c.read.speed > 20)],
      once: perJob,
      topic: 'slow down',
    }),
    remark('heavy.slow.still', {
      on: 'watch',
      who: 'dagny',
      when: [flying, (world) => !near(150)(world), tooFast],
      once: perJob,
      urgency: 'now',
    }),
    remark('heavy.sinks', {
      on: 'watch',
      who: 'dagny',
      when: [
        flying,
        near(300),
        aloft((c) => c.read.climb < -3.4 && c.read.height > 5 && c.read.height < 32 && c.read.speed < 14),
      ],
      urgency: 'now',
      every: 40,
    }),
    remark('heavy.down', {
      on: 'flight:touchdown',
      who: 'dagny',
      when: [
        ...[mine, heavy, inSorrel, whole, unsaid('heavy.down')],
        ...[(_: World, e: Touchdown) => e.aloft >= 8, grade('soft', 'firm')],
      ],
      once: true,
      after: 0.8,
    }),
    remark('heavy.down.hard', {
      on: 'flight:touchdown',
      who: 'dagny',
      when: [mine, heavy, inSorrel, (_, e) => e.aloft >= 8, grade('hard')],
      urgency: 'now',
      every: 60,
    }),
    remark('heavy.thanks', { on: 'jobs:paid', who: 'tilda', when: [paid], once: true }),
    remark('heavy.thanks.again', { on: 'jobs:paid', who: 'tilda', ways: 2, when: [paid] }),
  ],
});
