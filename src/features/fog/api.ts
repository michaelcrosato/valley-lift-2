import { clamp01, defineState, hashString, Rng, vec3, type Vec3, type World } from '#kernel/index.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { showersOn } from '#features/showers/api.ts';
import { FOG_SOFT, fogLevel, type Hole } from '#world/weather.ts';

/** Where a rotor has mixed dry air from above into the fog. It opens slowly, and closes again when nobody stirs. */
export interface Opening {
  x: number;
  z: number;
  /** 0 to 1: how far it has got down to the ground. */
  open: number;
  /** Metres from the top of the fog to the ground there. */
  deep: number;
}

export interface FogData {
  /** Metres from the river to the top of the fog, 0 when there is none. */
  deep: number;
  holes: Opening[];
  /** For tools and tests: how deep it is whatever the hour, or null for what the morning brings. */
  held: number | null;
}
export const Fog = defineState<FogData>('fog', () => ({ deep: 0, holes: [], held: null }));

/** How the fog of a night comes and goes. The sun is up at six, but it takes a while to get through. */
const share = daily(
  [2, 0],
  [4.5, 0.85],
  [5.8, 1],
  [6.6, 0.96],
  [7.4, 0.7],
  [8.2, 0.34],
  [8.9, 0.09],
  [9.3, 0],
);

/**
 * How deep the fog of a morning is when there is most of it, in metres over the river. It takes a wet evening and a still
 * night, so whoever saw it rain at five can guess. The first morning has none, the second always does. Later on it is
 * about two mornings in five.
 */
export const fogOn = (day: number, seed: number): number => {
  if (day <= 1) return 0;
  if (day === 2) return 44;
  const r = new Rng(hashString(`fog of day ${day}`, seed));
  const midnight = (day - 1) * 24;
  const wet = showersOn(day - 1, seed).some((s) => s.from + s.lasts > midnight - 8);
  if (!r.chance(wet ? 0.65 : 0.12)) return 0;
  return wet ? r.range(30, 52) : r.range(16, 30);
};

/** How deep it is at an hour, in metres over the river. */
export const fogDepth = (hours: number, seed: number): number =>
  fogOn(Math.floor(hours / 24) + 1, seed) * share(hours % 24);

/** The holes as they are at the moment, for the sums in src/world/weather.ts. */
export const holesIn = (s: FogData): Hole[] =>
  s.holes.map((h) => ({ x: h.x, z: h.z, off: h.open * (h.deep + FOG_SOFT) }));

/** How high above the sea the top of the fog is at a spot, or undefined when there is none anywhere. */
export const fogTop = (world: World, x: number, z: number): number | undefined => {
  const s = world.state(Fog);
  return s.deep > 0 ? fogLevel(s.deep, holesIn(s), x, z) : undefined;
};

/** How thick the fog is at a place, 0 to 1. */
export const fogAt = (world: World, at: Vec3): number => {
  const top = fogTop(world, at.x, at.z);
  if (top === undefined) return 0;
  // The last of it is thin as well as low.
  return clamp01((top - at.y) / FOG_SOFT) * clamp01(world.state(Fog).deep / 10);
};

/** Condition: a morning with fog that has not lifted yet. */
export const foggy = (world: World): boolean =>
  world.hasState(Fog) && world.state(Fog).deep > 12 && hourOf(world) < 10;

/** The pad of a place lies in fog, so nobody there can see what they hear. */
export const blind = (world: World, place: string): boolean => {
  const p = world.hasState(Fog) ? world.content(PLACES).get(place) : undefined;
  return p !== undefined && fogAt(world, vec3(p.x, world.use(Ground).height(p.x, p.z) + 3, p.z)) > 0.5;
};

declare module '#kernel/events.ts' {
  interface GameCommands {
    /** Holds the fog at a depth, or lets it go by the morning again. For tools and tests. */
    'fog:hold': { deep: number | null };
  }
}
