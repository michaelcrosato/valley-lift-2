import { vec3, type ContentEntry, type GameEvents, type World } from '#kernel/index.ts';
import { Hold } from '#features/cargo/api.ts';
import { hoursAt, isDark } from '#features/clock/api.ts';
import { Craft, mine } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs, idle, perJob, workedBefore, working } from '#features/jobs/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt } from '#features/places/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Bakery, smokes } from './api.ts';
import { FIRST, TOWN } from './town.ts';

/** What is said about bread. The town has only one voice on the radio, and she stands in the queue herself. */

const calls = onNet(TOWN);
const light = (world: World): boolean => !isDark(world);
const white = (world: World): boolean => blind(world, TOWN);
const rare = (_: World, e: GameEvents['bakery:lit']): boolean => e.rare;
const at =
  (id: string) =>
  (_: World, e: GameEvents['landmark:in']): boolean =>
    e.id === id;
const bound = (world: World): boolean => world.state(Jobs).active?.to === TOWN;

/** Hours for which a street smells of an oven after its fire was lit. */
const SMELLS = 5;
/** On its way to her the wind comes down the gorge. It has to blow at least so hard, m/s, and from there. */
const DRIFTS = 1;
const air = vec3();
/** The wind carries it from the bakery to the bridge. */
const smells = (world: World): boolean => {
  const { batch } = world.state(Bakery);
  if (!batch || hoursAt(world) - batch.lit > SMELLS) return false;
  const [from, to] = [world.define(LANDMARKS, TOWN), world.define(LANDMARKS, 'six-arch')];
  const y = world.use(Ground).top(to.x, to.z, Infinity) + 8;
  windAt(air, world, { x: to.x, y, z: to.z });
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const along = (air.x * dx + air.z * dz) / Math.hypot(dx, dz);
  return along > DRIFTS && along > 0.6 * Math.hypot(air.x, air.z);
};

/** A sack has burst in there, and what comes out of the door is white. */
const flies = (world: World, { craft }: GameEvents['cargo:hurt']): boolean =>
  !world.need(craft, Craft).wrecked && world.need(craft, Hold).crates.some((c) => c.kind === 'flour');

export const remarks: readonly ContentEntry[] = [
  remark('bakery.snow', {
    on: 'cargo:hurt',
    who: FIRST,
    when: [mine, calls, flies, (world) => playerAt(world)?.place === TOWN],
    once: true,
    after: 3,
  }),
  remark('bakery.lit', {
    on: 'bakery:lit',
    who: [FIRST, 'dagny'],
    when: [rare, calls, unsaid('bakery.lit')],
    once: true,
    after: 3,
  }),
  remark('bakery.lit.again', {
    on: 'bakery:lit',
    who: FIRST,
    ways: 2,
    when: [rare, calls],
    every: 900,
    after: 3,
  }),
  remark('bakery.queue', {
    on: 'bakery:ready',
    who: FIRST,
    when: [calls, (world) => world.state(Bakery).line[0] === FIRST],
    once: true,
    after: 2,
  }),
  remark('bakery.sold', {
    on: 'bakery:sold',
    who: FIRST,
    // She may have passed it on.
    when: [calls, (world, e) => e.who === FIRST && world.state(Bakery).had.includes(FIRST)],
    once: true,
    after: 9,
  }),
  remark('bakery.bare', {
    on: 'bakery:bare',
    who: FIRST,
    when: [calls, unsaid('bakery.bare')],
    once: true,
    after: 4,
  }),
  remark('bakery.bare.again', {
    on: 'bakery:bare',
    who: FIRST,
    ways: 3,
    when: [calls],
    every: 600,
    after: 4,
  }),
  // The only thing of the town that stands up out of the fog.
  remark('bakery.fog', {
    on: 'landmark:in',
    who: FIRST,
    when: [at(TOWN), working('fly'), bound, calls, white, said('sorrel.near.fog'), smokes],
    once: true,
  }),
  remark('bakery.fog.again', {
    on: 'landmark:in',
    who: FIRST,
    when: [at(TOWN), working('fly'), bound, calls, white, said('bakery.fog'), smokes],
    once: perJob,
  }),
  remark('bakery.smells', {
    on: 'landmark:in',
    who: 'ylva',
    when: [at('gorge'), said('narrows.sign'), calls, light, smells, said('narrows.mother')],
    every: 5000,
    urgency: 'chat',
  }),
  // She has a mast to look out from.
  remark('bakery.home', {
    on: 'flight:touchdown',
    who: 'dagny',
    when: [
      mine,
      (_, e) => e.aloft >= 8,
      (world) => playerAt(world)?.place === HOME,
      idle,
      workedBefore,
      smokes,
      light,
      said('bakery.lit'),
    ],
    once: true,
    after: 1.2,
  }),
];
