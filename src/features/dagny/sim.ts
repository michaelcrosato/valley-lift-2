import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import '#features/cargo/api.ts';
import { between, dayOf, hoursAt, isDark, strikes } from '#features/clock/api.ts';
import '#features/countryside/api.ts';
import { CALLERS } from '#features/earshot/api.ts';
import { AIRFRAMES, Hanging, mine, playerCraft, type CraftData } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { idle, Jobs, nothingOn, perJob, waited, workedBefore, working } from '#features/jobs/api.ts';
import { unlit } from '#features/lights/api.ts';
import '#features/mend/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { PEOPLE } from '#features/people/api.ts';
import { goalOf, playerAt, PLACES } from '#features/places/api.ts';
import { RECOVERY } from '#features/player/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import '#features/sheep/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { wiresNear } from '#features/telegraph/api.ts';
import { rain } from './rain.ts';

/** Something about the helicopter you fly, while it still flies. */
const craft =
  (is: (c: CraftData, world: World) => boolean) =>
  (world: World): boolean => {
    const c = playerCraft(world)?.craft;
    return c?.wrecked === false && is(c, world);
  };

/** Not the rope of a ferry. */
const wire = (_: World, e: GameEvents['telegraph:cut']): boolean => !e.rope;
type Touchdown = GameEvents['flight:touchdown'];
const grade =
  (g: Touchdown['grade']) =>
  (_: World, e: Touchdown): boolean =>
    e.grade === g;
const flying = craft(() => true);
const aloft = craft((c) => !c.read.landed);
const hidden = (world: World): boolean => {
  const you = playerCraft(world);
  return you !== undefined && unlit(world, you.entity);
};
type Ruined = GameEvents['countryside:ruined'];
const hay = (_: World, e: Ruined): boolean => e.what !== 'scarecrow';
const ruined =
  (least: number) =>
  (_: World, e: Ruined): boolean =>
    e.count >= least;
/** Low, and on the way to where it matters what hangs there. The wires are about as high as a house. */
const wiresAhead = (world: World): boolean => {
  const c = playerCraft(world)?.craft;
  const at = playerAt(world);
  if (!c || !at || c.read.landed || c.read.height > 26 || c.read.speed < 5) return false;
  const wires = wiresNear(world, at.x, at.z);
  return wires !== undefined && wires.away < 25 + c.read.speed * 3.5;
};
/** It came down out of the air, and did not just hop. */
const flew = (_: World, e: Touchdown): boolean => e.aloft >= 8;
const atGoal = (world: World): boolean => {
  const to = world.state(Jobs).active?.to;
  return to !== undefined && playerAt(world)?.place === to;
};
/** Nearer than this to where the job goes. */
const near =
  (metres: number) =>
  (world: World): boolean => {
    const to = world.state(Jobs).active?.to;
    const at = playerAt(world);
    if (to === undefined || !at) return false;
    const goal = goalOf(world, to);
    return Math.hypot(goal.x - at.x, goal.z - at.z) < metres;
  };
/** Whoever flies without a light in the dark may be as high as they like. */
const high = [
  craft((c) => c.read.height > 130),
  // Nobody sees you in there, and she sees nothing out of hers.
  (world: World): boolean => !hidden(world) && !blind(world, HOME),
];
const atHome = (world: World): boolean => playerAt(world)?.place === HOME;
/** Down at home for long enough to notice that nobody comes with anything. */
const waiting = (world: World): boolean =>
  atHome(world) && nothingOn(world) && craft((c) => c.read.landed && c.read.landedFor > 13)(world);
/** She can see you from the tent. */
const inSight = (world: World): boolean => {
  const at = playerAt(world);
  const camp = world.define(PLACES, HOME);
  return at !== undefined && Math.hypot(camp.x - at.x, camp.z - at.z) < 700;
};
/** In the air with less than this of it in order. */
const broken = (most: number): ((world: World) => boolean) =>
  craft((c) => c.condition < most && !c.read.landed && c.read.airborneFor > 3);
type Mended = GameEvents['mend:end'];
const kg = (world: World): { kg: number } => ({ kg: playerCraft(world)?.craft.load ?? 0 });

const total = (_: World, e: GameEvents['jobs:paid']): { total: number } => ({ total: e.slip.total });

/** Dagny Hale, Larkspur Ops: she watches the needle, the fuel and your landings, whatever the job is. */
export default defineSim({
  id: 'dagny',
  requires: ['jobs', 'player', 'talk', 'people', 'larkspur', 'clock', 'lights'],
  content: [
    SPEAKERS.entry('dagny', { name: 'dagny.name', role: 'dagny.role', pitch: 1, pace: 1 }),
    PEOPLE.entry('dagny', {
      name: 'dagny.name',
      figure: 'dagny',
      mass: 70,
      manner: 'hips',
      lives: { place: 'larkspur', home: 'radio' },
      voice: 172,
    }),
    CALLERS.entry('dagny', { place: 'larkspur', who: 'dagny', spot: 'radio', strikes: 'pan' }),

    remark('dagny.warn.vortex', {
      on: 'watch',
      who: 'dagny',
      when: [craft((c) => c.read.vortex > 0.55), craft((c) => c.read.height > 6)],
      urgency: 'now',
      every: 25,
    }),
    remark('dagny.warn.torque', {
      on: 'watch',
      who: 'dagny',
      when: [craft((c) => c.read.torque > 1.06 && c.assist !== 'full')],
      urgency: 'chat',
      every: 45,
    }),
    remark('dagny.warn.fuel', {
      on: 'watch',
      who: 'dagny',
      when: [craft((c, w) => c.fuel < 0.16 * w.define(AIRFRAMES, c.airframe).fuelMax && !c.read.landed)],
      every: 120,
    }),

    remark('dagny.warn.high', {
      on: 'watch',
      who: 'dagny',
      when: high,
      once: true,
      urgency: 'chat',
    }),
    remark('dagny.warn.high.again', {
      on: 'watch',
      who: 'dagny',
      ways: 4,
      when: [...high, said('dagny.warn.high', 400)],
      urgency: 'chat',
      every: 600,
    }),

    // How she knows: she has the radio open, and hay is loud.
    remark('dagny.hay', {
      on: 'countryside:ruined',
      who: 'dagny',
      when: [mine, flying, hay],
      once: true,
      after: 1.2,
      urgency: 'chat',
    }),
    remark('dagny.hay.again', {
      on: 'countryside:ruined',
      who: 'dagny',
      when: [mine, flying, hay, ruined(9)],
      once: true,
      after: 1.2,
      urgency: 'chat',
      params: (_, e) => ({ count: e.count }),
    }),
    remark('dagny.hay.many', {
      on: 'countryside:ruined',
      who: 'dagny',
      when: [mine, flying, hay, ruined(9), ruined(40)],
      once: true,
      after: 1.2,
      urgency: 'chat',
    }),
    remark('dagny.sheep', {
      on: 'sheep:bolt',
      who: 'dagny',
      when: [mine, flying],
      once: true,
      after: 1.6,
      urgency: 'chat',
    }),
    remark('dagny.sheep.again', {
      on: 'sheep:bolt',
      who: 'dagny',
      ways: 3,
      when: [mine, flying, said('dagny.sheep', 600)],
      after: 1.6,
      urgency: 'chat',
      every: 1500,
    }),
    remark('dagny.scarecrow', {
      on: 'countryside:ruined',
      who: 'dagny',
      when: [mine, flying, (_, e) => e.what === 'scarecrow'],
      once: true,
      after: 1.2,
      urgency: 'chat',
    }),

    remark('dagny.take', { on: 'jobs:accepted', who: 'dagny', ways: 5 }),
    remark('dagny.nag', {
      on: 'watch',
      who: 'dagny',
      when: [waited('load', 40), craft((c) => c.engine === 'off')],
      every: 40,
    }),
    remark('dagny.engine', {
      on: 'flight:engine',
      who: 'dagny',
      when: [(_, e) => e.state === 'running'],
      once: true,
      urgency: 'chat',
    }),
    remark('dagny.loaded', {
      on: 'jobs:stage',
      who: 'dagny',
      ways: 4,
      when: [(_, e) => e.before === 'load' && e.stage === 'fly'],
      params: kg,
    }),
    remark('dagny.up', {
      on: 'flight:liftoff',
      who: 'dagny',
      ways: 4,
      // With something on the hook she is not done watching yet.
      when: [(world, e) => working('fly')(world) && !world.has(e.craft, Hanging)],
      once: perJob,
    }),
    remark('dagny.slow', {
      on: 'watch',
      who: 'dagny',
      when: [working('fly'), near(440), craft((c) => c.read.speed > 24)],
      once: true,
      topic: 'slow down',
    }),
    remark('dagny.slow.again', {
      on: 'watch',
      who: 'dagny',
      ways: 5,
      when: [working('fly'), near(320), craft((c) => c.read.speed > 30), workedBefore],
      once: perJob,
      every: 900,
      topic: 'slow down',
    }),
    remark('dagny.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      ways: 5,
      after: 1,
      params: total,
    }),
    remark('dagny.paid.poor', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.total < e.slip.job.pay * 0.94, () => true],
      after: 1,
      params: total,
    }),
    remark('dagny.dropped', {
      on: 'jobs:failed',
      who: 'dagny',
      when: [(_, { why }) => why === 'dropped'],
    }),
    remark('dagny.hurt', {
      on: 'cargo:hurt',
      who: 'dagny',
      when: [mine, craft(() => true)],
      after: 0.6,
      urgency: 'chat',
    }),

    remark('dagny.down.first', {
      on: 'flight:touchdown',
      who: 'dagny',
      when: [mine, flew, atGoal, grade('soft')],
      once: true,
      after: 0.8,
    }),
    remark('dagny.down.soft', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 4,
      when: [mine, flew, atGoal, grade('soft')],
      every: 240,
      after: 0.8,
    }),
    remark('dagny.down.firm', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 3,
      when: [mine, flew, atGoal, grade('firm')],
      every: 240,
      after: 0.8,
    }),
    remark('dagny.down.hard', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 3,
      when: [mine, flew, atGoal, grade('hard')],
      urgency: 'now',
    }),
    remark('dagny.home', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 6,
      when: [mine, flew, atHome, idle, workedBefore],
      once: (world) => world.state(Jobs).done.length,
      after: 1.2,
      params: (world) => ({ money: world.state(Outfit).money }),
    }),

    remark('dagny.free', {
      on: 'watch',
      who: 'dagny',
      ways: 5,
      when: [waiting, workedBefore, between(5, 21)],
      once: (world) => world.state(Jobs).done.length,
      urgency: 'chat',
    }),

    remark('dagny.dusk', {
      on: 'clock:struck',
      who: 'dagny',
      ways: 2,
      when: [strikes(17.5), aloft],
      once: dayOf,
    }),
    remark('dagny.dawn', { on: 'clock:struck', who: 'dagny', when: [strikes(6), aloft], once: dayOf }),
    remark('dagny.light', {
      on: 'lights:switched',
      who: 'dagny',
      when: [mine, (_, e) => e.on, isDark, inSight],
      once: true,
      after: 0.8,
    }),
    remark('dagny.late', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 2,
      when: [mine, flew, atHome, idle, workedBefore, between(21.5, 4)],
      // Once a night, and a night has two dates.
      once: (world) => Math.floor(hoursAt(world) / 24 + 0.5),
      after: 1.2,
    }),
    remark('dagny.paid.night', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [isDark, (_, e) => e.slip.job.pay > 0],
      once: true,
      after: 1,
    }),

    ...rain,

    remark('dagny.wires', {
      on: 'watch',
      who: 'dagny',
      when: [wiresAhead],
      once: true,
      urgency: 'now',
    }),
    remark('dagny.wires.cut', {
      on: 'telegraph:cut',
      who: 'dagny',
      when: [mine, craft(() => true), wire, (_, e) => !e.live],
      once: true,
      after: 2,
    }),
    remark('dagny.wires.cut.again', {
      on: 'telegraph:cut',
      who: 'dagny',
      when: [mine, craft(() => true), wire, (_, e) => !e.live, (_, e) => e.count > 4],
      every: 60,
      after: 2,
      params: (_, e) => ({ count: e.count }),
    }),
    remark('dagny.wires.live', {
      on: 'telegraph:cut',
      who: 'dagny',
      when: [mine, craft(() => true), wire, (_, e) => e.live],
      once: true,
      after: 2,
    }),
    remark('dagny.wires.live.again', {
      on: 'telegraph:cut',
      who: 'dagny',
      when: [mine, craft(() => true), wire, (_, e) => e.live],
      every: 60,
      after: 2,
    }),
    remark('dagny.rattle', {
      on: 'watch',
      who: 'dagny',
      when: [broken(0.8), unsaid('dagny.mend'), unsaid('dagny.mend.bad')],
      once: true,
      after: 2.5,
    }),
    remark('dagny.rattle.bad', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      when: [broken(0.3), (world) => !atHome(world)],
      every: 180,
      after: 2.5,
    }),
    remark('dagny.mend', {
      on: 'mend:begin',
      who: 'dagny',
      ways: 2,
      when: [mine],
      every: 20,
    }),
    remark('dagny.mend.bad', {
      on: 'mend:begin',
      who: 'dagny',
      ways: 2,
      when: [mine, (_, e) => e.condition < 0.4],
      every: 20,
    }),
    remark('dagny.mended', {
      on: 'mend:end',
      who: 'dagny',
      ways: 3,
      when: [mine, (_, e: Mended) => e.whole && e.cost > 0],
      after: 0.7,
      params: (_, e) => ({ cost: e.cost }),
    }),
    remark('dagny.mend.cut', {
      on: 'mend:end',
      who: 'dagny',
      ways: 2,
      when: [mine, (_, e: Mended) => !e.whole, craft((c) => c.engine === 'starting')],
      urgency: 'now',
    }),
    remark('dagny.crash', {
      on: 'flight:crash',
      who: 'dagny',
      when: [mine],
      hush: true,
      after: 0.9,
      urgency: 'now',
    }),
    remark('dagny.crash.water', {
      on: 'flight:crash',
      who: 'dagny',
      when: [mine, (_, e) => e.cause === 'water'],
      hush: true,
      after: 0.9,
      urgency: 'now',
    }),
    remark('dagny.crash.wire', {
      on: 'flight:crash',
      who: 'dagny',
      when: [mine, (_, e) => e.cause === 'wire'],
      hush: true,
      after: 0.9,
      urgency: 'now',
    }),
    remark('dagny.recovered', {
      on: 'player:ready',
      who: 'dagny',
      ways: 2,
      when: [(_, e) => e.again],
      hush: true,
      after: 1,
      params: () => ({ cost: RECOVERY }),
    }),
  ],
});
