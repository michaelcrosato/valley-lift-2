import {
  clamp,
  defineRegistry,
  defineState,
  lerp,
  noise1,
  set3,
  smoothstep,
  vec3,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { daily } from '#features/clock/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { channelAt, type Channel } from './channel.ts';

/** Up the valley, from the camp past the bridge to Sorrel, as a heading. The wind takes that way by day. */
export const UP = 0.95;

/** A steady wind. */
export interface Wind {
  /** Where it blows toward, as a compass heading. */
  toward: number;
  /** How fast, m/s. */
  wind: number;
}

export interface WeatherData extends Wind {
  /** The wind above the hills, which carries the clouds. `toward` and `wind` themselves are for the valley below it. */
  high: Wind;
  /** How rough the air is, 0 to 1. */
  rough: number;
  /** How far the air had moved east and south, in metres, when the wind last changed, and when that was. */
  drift: { x: number; z: number; since: number };
  /** Up to which hour the wind has wandered on, or nothing if nobody has looked yet. */
  seen: number | null;
}

export const Weather = defineState<WeatherData>(
  'weather',
  () => ({
    toward: UP,
    wind: 4.2,
    high: { toward: UP, wind: 4.2 },
    rough: 0.35,
    drift: { x: 0, z: 0, since: 0 },
    seen: null,
  }),
  {
    version: 5,
    // The first version worked out where the gusts are from the time alone. In the first two the sun stood still, and in
    // the first three the wind did while hours went by like seconds. The first four had one wind for the whole sky.
    migrate: (old) => {
      const { toward, wind, rough, drift, seen } = old as Wind & Partial<WeatherData> & { rough: number };
      const high = { toward, wind };
      return { toward, wind, high, rough, drift: drift ?? { x: 0, z: 0, since: 0 }, seen: seen ?? null };
    },
  },
);

/**
 * Something else that moves the air, such as a shower. It adds its own wind at a place, `up` metres above the ground, to
 * `out`, and returns how rough it makes the air there, 0 to 1.
 */
export const AIR = defineRegistry<(out: Vec3, world: World, at: Vec3, up: number) => number>('weather.air');
/** Something that takes the view at a place, such as fog: the share of light that is lost with every metre. */
export const HAZE = defineRegistry<(world: World, at: Vec3) => number>('weather.haze');

/** The share of light that clear air takes with every metre. */
const CLEAR = 0.00015;
const lossAt = (world: World, at: Vec3): number => {
  let lost = CLEAR;
  for (const haze of world.content(HAZE).values()) lost += haze(world, at);
  return lost;
};
/** Where so much of the light is lost with every metre, a dark thing this far off is as pale as the air, but for a 50th. */
const sight = (lost: number): number => 3.9 / lost;
/** How far one can see from a place, in metres, if it is everywhere as it is there. */
export const sightAt = (world: World, at: Vec3): number => sight(lossAt(world, at));
/** How far one can see from one place towards another, with what lies between the two. */
export const sightBetween = (world: World, from: Vec3, to: Vec3): number => {
  let lost = 0;
  for (const t of [0.1, 0.3, 0.5, 0.7, 0.9])
    lost += lossAt(world, vec3(lerp(from.x, to.x, t), lerp(from.y, to.y, t), lerp(from.z, to.z, t))) / 5;
  return sight(lost);
};

/**
 * How the valley breathes. By day its slopes are warm and draw the air up from below. In the evening it gets heavy, stands
 * still for a while, and runs back down until morning. m/s up the valley.
 */
const breathAt = daily([5.5, -3.2], [8.687, 0], [13.5, 1.5], [17, 0.2], [18.6, -1.9], [21, -3.4]);
/** How much of the wind above gets down between the hills. At night cold air lies there and will not be stirred. */
const reachAt = daily([5.5, 0.28], [8.687, 1], [16.5, 1], [18.6, 0.45], [21, 0.27]);

/** The wind in the valley at an hour, under one that blows above the hills. */
export const valleyWind = (out: Wind, high: Wind, hour: number): Wind => {
  const down = high.wind * reachAt(hour);
  const breath = breathAt(hour);
  const x = Math.sin(high.toward) * down + Math.sin(UP) * breath;
  const north = Math.cos(high.toward) * down + Math.cos(UP) * breath;
  out.wind = Math.hypot(x, north);
  // On its way round it is hardly there, and the way it blows then means nothing.
  if (out.wind > 0.01) out.toward = Math.atan2(x, north);
  return out;
};

/** How rough the air is at an hour. The sun stirs it: it is worst in the early afternoon, and at dawn it lies still. */
export const roughAt = daily(
  [4, 0.12],
  [7, 0.25],
  [8.687, 0.35],
  [13.5, 0.6],
  [16, 0.5],
  [18.5, 0.22],
  [21, 0.14],
);
/** How much mist lies in the valley at an hour: 1 at dawn, and none once the sun has had a few hours at it. */
export const mistAt = daily([5.5, 1], [7, 0.85], [8.687, 0.5], [10.5, 0.12], [12, 0], [19, 0], [23, 0.4]);

/** How far the air has moved since the beginning. Gusts, leaves and clouds go with it. */
export const driftOf = (s: WeatherData, time: number): { x: number; z: number } => {
  const far = s.wind * (time - s.drift.since);
  return { x: s.drift.x + Math.sin(s.toward) * far, z: s.drift.z - Math.cos(s.toward) * far };
};

/** Kilograms in a cubic metre of air at a height above the sea. */
export const airDensity = (y: number): number => 1.212 * Math.exp(-y / 9200);

/** The pattern of the gusts lies along the valley and stays that way when the wind turns, or it would jump about. */
const GRAIN = { x: Math.sin(UP), z: -Math.cos(UP) };

/** The steady wind at a place, as the land steers it. */
export interface Flow extends Channel {
  /** How fast it blows compared with the wind in the open. `x` and `z` say which way. */
  gain: number;
}
const flow: Flow = { x: 1, z: 0, closed: 0, wall: 0, gain: 1 };

/**
 * Between two walls the wind has one way to go, and less room to do it in. The answer is used again at the next call, so
 * read it at once.
 */
export const flowAt = (s: Wind, ground: GroundService, at: Vec3): Readonly<Flow> => {
  const g = ground.height(at.x, at.z);
  // The walls count for a while above their own height, so look from lower down.
  const from = g + Math.max(0.5, at.y - g) * 0.55;
  channelAt(flow, (x, z) => ground.height(x, z), at.x, from, at.z);
  const dx = Math.sin(s.toward);
  const dz = -Math.cos(s.toward);
  const turned = smoothstep(0, 0.45, flow.closed);
  const fast = (dx * flow.x + dz * flow.z) * (1 + 1.3 * flow.closed);
  const x = lerp(dx, flow.x * fast, turned);
  const z = lerp(dz, flow.z * fast, turned);
  flow.gain = Math.hypot(x, z);
  flow.x = x / (flow.gain || 1);
  flow.z = z / (flow.gain || 1);
  return flow;
};

/** Between these heights above the ground the wind of the valley turns into the one above the hills. */
const LEAVES = [130, 380] as const;
const between: Wind = { toward: 0, wind: 0 };
/** The steady wind so many metres above the ground. The answer is used again at the next call. */
const windUp = (s: WeatherData, up: number): Readonly<Wind> => {
  if (up <= LEAVES[0]) return s;
  const { high } = s;
  if (up >= LEAVES[1]) return high;
  const t = smoothstep(...LEAVES, up);
  const x = lerp(Math.sin(s.toward) * s.wind, Math.sin(high.toward) * high.wind, t);
  const north = lerp(Math.cos(s.toward) * s.wind, Math.cos(high.toward) * high.wind, t);
  between.wind = Math.hypot(x, north);
  between.toward = Math.atan2(x, north);
  return between;
};

const stir = vec3();
/**
 * How the air moves at a place, in m/s. Slower near the ground, up the side of a hill that faces the wind and down
 * behind it, along a gorge and faster the narrower it is, with gusts carried along. And whatever else moves it.
 */
export const windAt = (out: Vec3, world: World, at: Vec3): Vec3 => {
  const s = world.state(Weather);
  const ground = world.use(Ground);
  const g = ground.height(at.x, at.z);
  const agl = Math.max(0.5, at.y - g);
  const air = windUp(s, agl);
  const steady = air.wind;
  const { x: dx, z: dz, gain, closed, wall } = flowAt(air, ground, at);
  // Slower near the ground, but a gorge is full of wind right down to the bottom.
  const open = clamp(0.32 + 0.68 * (agl / 90) ** 0.45, 0, 1.15);
  const speed = steady * gain * lerp(open, Math.max(open, 0.94), closed);
  set3(stir, 0, 0, 0);
  let wild = 0;
  for (const more of world.content(AIR).values()) wild += more(stir, world, at, agl);

  // Air has to follow the land.
  const reach = 45;
  const slope =
    (ground.height(at.x + dx * reach, at.z + dz * reach) -
      ground.height(at.x - dx * reach, at.z - dz * reach)) /
    (2 * reach);
  const lift = speed * clamp(slope, -0.9, 0.9) * Math.exp(-agl / 170);

  // Rougher behind ridges, beside rock and just above the trees.
  const lee = smoothstep(0.05, 0.5, -slope) * Math.exp(-agl / 220);
  const rough =
    s.rough *
      (0.35 + 1.5 * lee + 0.7 * wall + 0.7 * closed + 0.5 * Math.exp(-((agl - 25) ** 2) / 900)) *
      (0.4 + speed * 0.16) +
    wild;
  const drift = driftOf(s, world.time);
  const x = at.x - drift.x;
  const z = at.z - drift.z;
  const along = x * GRAIN.x + z * GRAIN.z;
  const across = x * GRAIN.z - z * GRAIN.x;
  const gust = noise1(along / 70, 11) * 0.7 + noise1(along / 23 + across / 60, 12) * 0.45;
  const side = noise1(along / 48 + 7, 13) * 0.6 + noise1(along / 17 + across / 40, 14) * 0.4;
  const bump = noise1(along / 34 + 3, 15) * 0.6 + noise1(along / 11 + across / 30, 16) * 0.4;
  const u = speed + gust * rough * 2.6;
  const v = side * rough * 2.0;
  // Rock throws it up and down more than it does from side to side.
  const up = bump * rough * lerp(1.7, 3.6, Math.max(lee, wall, closed)) * smoothstep(1, 12, agl);
  return set3(out, dx * u - dz * v + stir.x, lift + up + stir.y, dz * u + dx * v + stir.z);
};
