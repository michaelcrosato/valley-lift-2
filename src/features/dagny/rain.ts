import { vec3, type ContentEntry, type World } from '#kernel/index.ts';
import { dayOf } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { idle, Jobs, workedBefore, working } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { goalOf, playerAt, PLACES } from '#features/places/api.ts';
import { rainAt, rainy } from '#features/showers/api.ts';
import { remark } from '#features/talk/api.ts';
import { AIR } from '#features/weather/api.ts';

const flying = (world: World): ReturnType<typeof playerAt> => {
  const you = playerAt(world);
  return you && !you.craft.wrecked && !you.craft.read.landed ? you : undefined;
};
const onYou = (world: World): number => {
  const you = flying(world);
  return you ? rainAt(world, you.x, you.z) : 0;
};

/** How close it is too late to choose another way, and how far off one can tell rain from haze. Metres. */
const SEEN = [450, 2200] as const;
/** Rain hangs across the straight way to where the job goes. */
const across = (world: World): boolean => {
  const you = flying(world);
  const to = world.state(Jobs).active?.to;
  if (!you || to === undefined || onYou(world) > 0.05) return false;
  const goal = goalOf(world, to);
  const [dx, dz] = [goal.x - you.x, goal.z - you.z];
  const far = Math.hypot(dx, dz);
  for (let d: number = SEEN[0]; d < Math.min(far, SEEN[1]); d += 125)
    if (rainAt(world, you.x + (dx * d) / far, you.z + (dz * d) / far) > 0.45) return true;
  return false;
};

/** The wind that runs ahead of the rain has reached the helicopter, and the rain has not. */
const shoved = (world: World): boolean => {
  const you = flying(world);
  if (!you || onYou(world) > 0.12) return false;
  const air = vec3();
  world.content(AIR).get('showers')?.(air, world, you, you.y - world.use(Ground).height(you.x, you.z));
  return Math.hypot(air.x, air.z) > 3.2;
};

const nearHome = (world: World): boolean => {
  const you = flying(world);
  const camp = world.define(PLACES, HOME);
  const away = you ? Math.hypot(camp.x - you.x, camp.z - you.z) : 0;
  return away > 300 && away < 1000;
};
/** On the pad at home with the engine off, where one can hear the canvas. */
const parked = (world: World): boolean => {
  const you = playerAt(world);
  return you?.place === HOME && you.craft.engine === 'off' && !you.craft.wrecked;
};

/** What Dagny has to say about rain: what it is the first time, and what she thinks of it after that. */
export const rain: readonly ContentEntry[] = [
  remark('dagny.rain.ahead', { on: 'watch', who: 'dagny', when: [working('fly'), across], once: true }),
  remark('dagny.rain.push', { on: 'watch', who: 'dagny', when: [shoved], once: true, after: 0.8 }),
  remark('dagny.rain.on', {
    on: 'watch',
    who: 'dagny',
    when: [(world) => onYou(world) > 0.5],
    once: true,
    after: 1.5,
  }),
  remark('dagny.rain.home', {
    on: 'watch',
    who: 'dagny',
    when: [rainy(HOME, 0.35), idle, workedBefore, nearHome],
    once: true,
    urgency: 'chat',
  }),
  remark('dagny.rain.camp', {
    on: 'watch',
    who: 'dagny',
    ways: 3,
    when: [rainy(HOME, 0.35), parked, workedBefore],
    once: dayOf,
    after: 2,
    urgency: 'chat',
  }),
];
