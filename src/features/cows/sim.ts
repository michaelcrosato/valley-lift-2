import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { ARNICA, Arnica, open, RUNA } from '#features/arnica/api.ts';
import { between, hoursAt } from '#features/clock/api.ts';
import '#features/countryside/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import '#features/ground/api.ts';
import '#features/hook/api.ts';
import { JOB_TYPES, perJob, waited, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { ERRANDS, findPerson, halt } from '#features/people/api.ts';
import { LANDINGS, PLACES, playerAt, standAt } from '#features/places/api.ts';
import { HOVERS, poleOf, STRETCH } from '#features/rig/api.ts';
import { remark, said } from '#features/talk/api.ts';
import '#features/weather/api.ts';
import { cowOf, Cows, DOWN, Herd, ORDER, STEP, Temper, type Who, type Worry } from './api.ts';
import { hang, POLE, tidy } from './alp.ts';
import { arrive, finish, HANDS, unsling } from './common.ts';
import { cowJob } from './job.ts';
import { graze, passed } from './meadows.ts';
import { COMMON, commonAt, far, post, seenFrom } from './places.ts';
import { slings } from './sling.ts';
import { feel, jolt, startle } from './temper.ts';

const on = workingOn(DOWN);
const hooking = workingOn(DOWN, 'hook');
const flying = workingOn(DOWN, 'fly');
type Offer = GameEvents['jobs:offered'] | GameEvents['jobs:accepted'];
const about = (_: World, e: Offer): boolean => e.job.about === DOWN;
const of =
  (who: Who) =>
  (_: World, e: Offer): boolean =>
    e.job.data.who === who;
const paid = (_: World, e: GameEvents['jobs:paid']): boolean => e.slip.job.about === DOWN;
/** It is about the one in the sling. */
const hers = (world: World, e: { readonly load: number }): boolean =>
  e.load === world.state(Cows).sling?.load;
const isOn =
  (who: Who) =>
  (world: World): boolean =>
    world.state(Cows).sling?.who === who;
const moody =
  (mood: GameEvents['cows:mood']['mood'], over?: Worry) =>
  (_: World, e: GameEvents['cows:mood']): boolean =>
    e.mood === mood && (over === undefined || e.over === over);
const allDown = (world: World): boolean => world.state(Cows).down.length === ORDER.length;
const off = (world: World): boolean => playerCraft(world)?.craft.engine === 'off';
const aloft = (world: World): boolean => playerCraft(world)?.craft.read.landed === false;
/** So near to the common that Tilda can see who it is, metres. */
const SEES = 430;
const inbound = (world: World): boolean => aloft(world) && seenFrom(world, COMMON) < SEES;
const inside =
  (yes: boolean) =>
  (_: World, e: GameEvents['cows:down']): boolean =>
    e.inside === yes;

/** What she calls out for, while the helicopter is over her. */
const WISHES = [
  ['lower', 3],
  ['higher', 2],
  ['still', 2],
  ['ahead', 2],
  ['back', 2],
  ['left', 2],
  ['right', 2],
] as const;
/** What she hears in the bell of the one who hangs there, over your radio. */
const WORRIES: readonly Worry[] = ['swings', 'turns', 'rushes', 'high', 'hangs'];
/** Seconds over her head after which there is an easier way. */
const TRIES = 100;

/** Where Yara waits: inside the gate of the common. And where Runa is by day, once she lives down there. */
const GATE = { x: -20.5, z: 5.5 } as const;
const MILKS = { x: -13.4, z: 13.2 } as const;
/** So long after the last one she has swept out the hut, hours, and so far off nobody sees her go. */
const SWEEPS = 9;
const UNSEEN = 400;

/** The last one is down. Runa shuts the door up there and comes after them, on foot. */
const leave = (world: World, asleep: boolean): void => {
  const { last, hand, sling } = world.state(Cows);
  const p = findPerson(world, RUNA);
  const you = playerAt(world);
  if (!open(world) || !allDown(world) || !last || hand || sling || !p || p.busy !== null) return;
  if (hoursAt(world) - last.hour < SWEEPS) return;
  const home = standAt(world.define(PLACES, 'sorrel'), { x: 12.9, z: 35.6, turn: 238 });
  if (!asleep && you && (far(you, p) < UNSEEN || far(you, home) < UNSEEN)) return;
  world.state(Arnica).closed = true;
  p.lives = { place: 'sorrel', home: 'well-far', meet: 'pad-far' };
  p.holds = null;
  halt(p, home.heading);
  Object.assign(p, { x: home.x, z: home.z, x0: home.x, z0: home.z, y: null, heading: home.heading });
};

/**
 * Runa's five cows have to come down from Arnica before the snow, and the track is gone. So they fly, one a day, on the
 * long line, each of them in her own way.
 */
export default defineSim({
  id: 'cows',
  requires: [
    ...['arnica', 'clock', 'countryside', 'flight', 'ground', 'hook', 'jobs', 'landmarks', 'larkspur'],
    ...['outfit', 'people', 'physics', 'places', 'player', 'rig', 'sorrel', 'talk', 'weather'],
  ],
  states: [Cows],
  components: [Temper],
  setup(world) {
    world.provide(Herd, { all: new Map(), at: 0 });
  },
  resume: passed,
  systems: [
    { id: 'cows.feel', phase: 'push', run: feel },
    {
      id: 'cows.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        hang(world, hooking(world));
        arrive(world);
        unsling(world);
      },
    },
    { id: 'cows.graze', phase: 'story', every: STEP, run: graze },
    {
      id: 'cows.tidy',
      phase: 'story',
      every: 2,
      run(world) {
        tidy(world, on(world));
        leave(world, false);
      },
    },
  ],
  on: {
    'clock:passed'(_, world) {
      finish(world);
      tidy(world, on(world), true);
      leave(world, true);
      passed(world);
    },
    'player:ready'(_, world) {
      tidy(world, on(world));
    },
    'hook:taut'({ load, speed }, world) {
      jolt(world, load, speed, 'jerk');
    },
    'hook:struck'({ load, speed }, world) {
      jolt(world, load, speed, 'knock');
    },
    'hook:lifted'({ load }, world) {
      const t = world.get(load, Temper);
      if (t && cowOf(t.who).starts) startle(t);
    },
  },
  content: [
    ...slings,
    JOB_TYPES.entry('cow', cowJob),
    LANDINGS.entry('cows-sling', {
      name: 'cows.sling',
      radius: STRETCH,
      hover: HOVERS,
      ring: true,
      where: post,
      when: (world) => hooking(world) && poleOf(world, POLE) !== undefined,
    }),
    LANDINGS.entry('cows-common', {
      name: 'cows.common',
      radius: 6,
      load: true,
      ring: true,
      where: () => COMMON,
      when: flying,
    }),
    ERRANDS.entry('cows-gate', (world, p) => {
      if (p.who !== HANDS || !on(world) || world.state(Cows).hand) return undefined;
      const { x, z } = commonAt(GATE.x, GATE.z);
      return { x, z, heading: Math.atan2(COMMON.x - x, z - COMMON.z), stays: true };
    }),
    ERRANDS.entry('cows-runa', (world, p) => {
      if (p.who !== RUNA || open(world) || !between(7.2, 17.6)(world)) return undefined;
      const { x, z } = commonAt(MILKS.x, MILKS.z);
      return { x, z, heading: Math.atan2(COMMON.x - x, z - COMMON.z) };
    }),

    remark('cows.call', {
      on: 'jobs:offered',
      who: [RUNA, 'dagny', RUNA, 'dagny'],
      when: [about, of('duchess'), () => true],
      once: true,
    }),
    ...ORDER.map((who) =>
      remark(`cows.call.${who}`, { on: 'jobs:offered', who: RUNA, when: [about, of(who)], once: true }),
    ),
    remark('cows.call.again', { on: 'jobs:offered', who: RUNA, ways: 2, when: [about] }),
    remark('cows.take', { on: 'jobs:accepted', who: RUNA, when: [about], once: true }),
    remark('cows.take.again', { on: 'jobs:accepted', who: RUNA, ways: 3, when: [about] }),
    remark('cows.nag', { on: 'watch', who: RUNA, when: [waited('hook', 70), hooking, off], once: perJob }),
    remark('cows.there', {
      on: 'landmark:in',
      who: RUNA,
      ways: 3,
      when: [(_, e) => e.id === ARNICA, hooking],
      once: perJob,
      urgency: 'chat',
    }),
    ...WISHES.map(([what, ways]) =>
      remark(`cows.${what}`, {
        on: 'rig:wants',
        who: RUNA,
        ways,
        when: [hers, (_, e) => e.what === what],
        urgency: 'chat',
      }),
    ),
    remark('cows.kneel', {
      on: 'watch',
      who: RUNA,
      ways: 3,
      when: [waited('hook', TRIES), hooking, aloft, said('cows.lower', TRIES)],
      once: perJob,
    }),
    remark('cows.hooked', { on: 'rig:on', who: RUNA, ways: 3, when: [hers], urgency: 'now', hush: true }),
    ...ORDER.map((who) =>
      remark(`cows.lifted.${who}`, {
        on: 'hook:lifted',
        who: RUNA,
        when: [hers, flying, isOn(who)],
        once: true,
        after: 1.5,
      }),
    ),
    remark('cows.kept', { on: 'hook:kept', who: RUNA, when: [hers, flying], once: true, after: 0.6 }),
    ...WORRIES.map((over) =>
      remark(`cows.mood.${over}`, {
        on: 'cows:mood',
        who: RUNA,
        ways: 2,
        when: [hers, flying, moody('uneasy', over)],
        every: 25,
        urgency: 'now',
      }),
    ),
    remark('cows.kicks', {
      on: 'cows:mood',
      who: RUNA,
      ways: 3,
      when: [hers, flying, moody('kicks'), said('cows.lifted.duchess', 4)],
      every: 12,
      urgency: 'now',
    }),
    remark('cows.calm', {
      on: 'cows:mood',
      who: RUNA,
      ways: 3,
      when: [hers, flying, moody('calm')],
      every: 40,
      urgency: 'chat',
    }),
    remark('cows.near', { on: 'watch', who: 'tilda', when: [flying, inbound], once: true }),
    remark('cows.near.again', {
      on: 'watch',
      who: 'tilda',
      ways: 4,
      when: [flying, inbound, said('cows.near', 600)],
      once: perJob,
    }),
    ...ORDER.map((who) =>
      remark(`cows.down.${who}`, {
        on: 'cows:down',
        who: 'tilda',
        when: [(_, e) => e.who === who, inside(true)],
        once: true,
        after: 2,
      }),
    ),
    remark('cows.down.out', { on: 'cows:down', who: 'tilda', ways: 2, when: [inside(false)], after: 2 }),
    remark('cows.thanks', {
      on: 'jobs:paid',
      who: [RUNA, 'dagny'],
      when: [paid],
      once: true,
      after: 2,
    }),
    remark('cows.thanks.again', {
      on: 'jobs:paid',
      who: RUNA,
      ways: 3,
      when: [paid, said('cows.thanks')],
      after: 2,
    }),
    remark('cows.last', {
      on: 'jobs:paid',
      who: [RUNA, 'dagny', RUNA],
      when: [paid, allDown, () => true],
      once: true,
      after: 2,
    }),
    remark('cows.lost', { on: 'jobs:failed', who: RUNA, ways: 2, when: [about, (_, e) => e.why === 'lost'] }),
    remark('cows.butter', {
      on: 'flight:touchdown',
      who: 'oleg',
      when: [mine, (world) => playerAt(world)?.place === 'sorrel', said('cows.thanks.again')],
      once: true,
      after: 7,
      urgency: 'chat',
    }),
    remark('cows.valley', {
      on: 'flight:touchdown',
      who: RUNA,
      ways: 5,
      when: [mine, (world) => !open(world) && playerAt(world)?.place === 'sorrel'],
      every: 400,
      after: 8,
      urgency: 'chat',
    }),
  ],
});
