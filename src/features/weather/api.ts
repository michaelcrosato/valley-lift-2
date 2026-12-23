import { clamp, defineState, lerp, noise1, set3, smoothstep, type Vec3, type World } from '#kernel/index.ts';
import { daily } from '#features/clock/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { channelAt, type Channel } from './channel.ts';

export interface WeatherData {
  /** Where the wind blows toward, as a compass heading. */
  toward: number;
  /** Steady wind well above the ground, m/s. */
  wind: number;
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
    toward: 0.95,
    wind: 4.2,
    rough: 0.35,
    drift: { x: 0, z: 0, since: 0 },
    seen: null,
  }),
  {
    version: 4,
    // The first version worked out where the gusts are from the time alone. In the first two the sun stood still, and in
    // the first three the wind did while hours went by like seconds.
    migrate: (old) => {
      const { toward, wind, rough, drift } = old as Omit<WeatherData, 'drift'> & Partial<WeatherData>;
      return { toward, wind, rough, drift: drift ?? { x: 0, z: 0, since: 0 }, seen: null };
    },
  },
);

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

/** The pattern of the gusts lies along this heading and stays that way when the wind turns, or it would jump about. */
const GRAIN = { x: Math.sin(0.95), z: -Math.cos(0.95) };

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
export const flowAt = (s: WeatherData, ground: GroundService, at: Vec3): Readonly<Flow> => {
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

/**
 * How the air moves at a place, in m/s. Slower near the ground, up the side of a hill that faces the wind and down
 * behind it, along a gorge and faster the narrower it is, with gusts carried along.
 */
export const windAt = (out: Vec3, world: World, at: Vec3): Vec3 => {
  const s = world.state(Weather);
  const ground = world.use(Ground);
  const g = ground.height(at.x, at.z);
  const agl = Math.max(0.5, at.y - g);
  const { x: dx, z: dz, gain, closed, wall } = flowAt(s, ground, at);
  // Slower near the ground, but a gorge is full of wind right down to the bottom.
  const open = clamp(0.32 + 0.68 * (agl / 90) ** 0.45, 0, 1.15);
  const speed = s.wind * gain * lerp(open, Math.max(open, 0.94), closed);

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
    (0.4 + speed * 0.16);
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
  return set3(out, dx * u - dz * v, lift + up, dz * u + dx * v);
};
