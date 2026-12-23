import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import '#features/cargo/api.ts';
import { AIRFRAMES, mine, playerCraft, type CraftData } from '#features/flight/api.ts';
import { idle, Jobs, workedBefore } from '#features/jobs/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { PEOPLE } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { RECOVERY } from '#features/player/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { remark } from '#features/talk/api.ts';

/** Something about the helicopter you fly, while it still flies. */
const craft =
  (is: (c: CraftData, world: World) => boolean) =>
  (world: World): boolean => {
    const c = playerCraft(world)?.craft;
    return c?.wrecked === false && is(c, world);
  };

type Touchdown = GameEvents['flight:touchdown'];
const grade =
  (g: Touchdown['grade']) =>
  (_: World, e: Touchdown): boolean =>
    e.grade === g;
/** It came down out of the air, and did not just hop. */
const flew = craft((c) => c.read.airborneFor >= 8);
const atGoal = (world: World): boolean => {
  const to = world.state(Jobs).active?.to;
  return to !== undefined && playerAt(world)?.place === to;
};
const atHome = (world: World): boolean => playerAt(world)?.place === HOME;
const kg = (world: World): { kg: number } => ({ kg: playerCraft(world)?.craft.load ?? 0 });

/** Dagny Hale, Larkspur Ops: she watches the needle, the fuel and your landings, whatever the job is. */
export default defineSim({
  id: 'dagny',
  requires: ['jobs', 'player', 'talk', 'people', 'larkspur'],
  content: [
    SPEAKERS.entry('dagny', { name: 'dagny.name', role: 'dagny.role', pitch: 1, pace: 1 }),
    PEOPLE.entry('dagny', {
      figure: 'dagny',
      mass: 70,
      manner: 'hips',
      lives: { place: 'larkspur', home: 'radio' },
    }),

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

    remark('dagny.take', { on: 'jobs:accepted', who: 'dagny', ways: 3 }),
    remark('dagny.loaded', {
      on: 'jobs:stage',
      who: 'dagny',
      ways: 2,
      when: [(_, e) => e.before === 'load' && e.stage === 'fly'],
      params: kg,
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

    remark('dagny.down.soft', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 2,
      when: [mine, flew, atGoal, grade('soft')],
    }),
    remark('dagny.down.firm', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 2,
      when: [mine, flew, atGoal, grade('firm')],
    }),
    remark('dagny.down.hard', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 2,
      when: [mine, flew, atGoal, grade('hard')],
      urgency: 'now',
    }),
    remark('dagny.home', {
      on: 'flight:touchdown',
      who: 'dagny',
      ways: 3,
      when: [mine, flew, atHome, idle, workedBefore],
      once: (world) => world.state(Jobs).done.length,
      after: 1.2,
      params: (world) => ({ money: world.state(Outfit).money }),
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
    remark('dagny.recovered', {
      on: 'player:ready',
      who: 'dagny',
      ways: 2,
      when: [(_, e) => e.again],
      after: 1,
      params: () => ({ cost: RECOVERY }),
    }),
  ],
});
