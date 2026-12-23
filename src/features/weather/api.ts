import { clamp, defineState, noise1, set3, smoothstep, type Vec3, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';

export interface WeatherData {
  /** Where the wind blows toward, as a compass heading. */
  toward: number;
  /** Steady wind well above the ground, m/s. */
  wind: number;
  /** How rough the air is, 0 to 1. */
  rough: number;
  /** Direction to the sun: compass heading, and height above the horizon. */
  sun: { heading: number; elevation: number };
}

/** Where the sun stands on the first morning. */
const MORNING = { heading: 2.02, elevation: 0.36 };

export const Weather = defineState<WeatherData>('weather', () => ({
  toward: 0.95,
  wind: 4.2,
  rough: 0.35,
  sun: { ...MORNING },
}));

/** Kilograms in a cubic metre of air at a height above the sea. */
export const airDensity = (y: number): number => 1.212 * Math.exp(-y / 9200);

/**
 * How the air moves at a place, in m/s. Slower near the ground, up the side of a hill that faces the wind and down
 * behind it, with gusts carried along.
 */
export const windAt = (out: Vec3, world: World, at: Vec3): Vec3 => {
  const s = world.state(Weather);
  const ground = world.use(Ground);
  const g = ground.height(at.x, at.z);
  const agl = Math.max(0.5, at.y - g);
  const dx = Math.sin(s.toward);
  const dz = -Math.cos(s.toward);
  const speed = s.wind * clamp(0.32 + 0.68 * (agl / 90) ** 0.45, 0, 1.15);

  // Air has to follow the land.
  const reach = 45;
  const slope =
    (ground.height(at.x + dx * reach, at.z + dz * reach) -
      ground.height(at.x - dx * reach, at.z - dz * reach)) /
    (2 * reach);
  const lift = speed * clamp(slope, -0.9, 0.9) * Math.exp(-agl / 170);

  // Rougher behind ridges and just above the trees.
  const lee = smoothstep(0.05, 0.5, -slope) * Math.exp(-agl / 220);
  const rough =
    s.rough * (0.35 + 1.5 * lee + 0.5 * Math.exp(-((agl - 25) ** 2) / 900)) * (0.4 + speed * 0.16);
  const along = at.x * dx + at.z * dz - world.time * s.wind;
  const across = at.x * dz - at.z * dx;
  const gust = noise1(along / 70, 11) * 0.7 + noise1(along / 23 + across / 60, 12) * 0.45;
  const side = noise1(along / 48 + 7, 13) * 0.6 + noise1(along / 17 + across / 40, 14) * 0.4;
  const bump = noise1(along / 34 + 3, 15) * 0.6 + noise1(along / 11 + across / 30, 16) * 0.4;
  const u = speed + gust * rough * 2.6;
  const v = side * rough * 2.0;
  return set3(out, dx * u - dz * v, lift + bump * rough * 1.7 * smoothstep(1, 12, agl), dz * u + dx * v);
};
