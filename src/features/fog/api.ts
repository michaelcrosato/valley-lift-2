import { clamp01, defineState, hashString, Rng, smoothstep, type Vec3, type World } from '#kernel/index.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { showersOn } from '#features/showers/api.ts';
import { riverOver } from '#world/river.ts';

/** Where a rotor has mixed dry air from above into the fog. It opens slowly, and closes again when nobody stirs. */
export interface Hole {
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
  holes: Hole[];
  /** For tools and tests: how deep it is whatever the hour, or null for what the morning brings. */
  held: number | null;
}
export const Fog = defineState<FogData>('fog', () => ({ deep: 0, holes: [], held: null }));

/** The share of light that fog takes with every metre where it is thickest. One sees a hundred and twenty metres. */
export const THICK = 0.032;
/** Metres from the top down to where it is as thick as it gets. */
export const SOFT = 9;
/** How many holes there can be at once. The shaders have room for as many. */
export const HOLES = 3;
/** Metres across which a hole is open all the way, and to where it fades. */
export const HOLE = { open: 24, ends: 46 } as const;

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

/** It does not lie flat. The same sum as `fogLie` in src/view/glsl/common.ts. */
export const lie = (x: number, z: number): number =>
  1 + 0.13 * Math.sin(x / 310 + 1.3 * Math.sin(z / 520)) + 0.1 * Math.sin(z / 270 + 0.7);

/** Metres that the holes take off the top of the fog at a spot. */
const holeAt = (s: FogData, x: number, z: number): number => {
  let off = 0;
  for (const h of s.holes) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d < HOLE.ends) off = Math.max(off, h.open * (h.deep + SOFT) * smoothstep(HOLE.ends, HOLE.open, d));
  }
  return off;
};

/** How high above the sea the top of the fog is at a spot, or undefined when there is none anywhere. */
export const fogTop = (world: World, x: number, z: number): number | undefined => {
  const s = world.state(Fog);
  return s.deep > 0 ? riverOver(x, z) + s.deep * lie(x, z) - holeAt(s, x, z) : undefined;
};

/** How thick the fog is at a place, 0 to 1. */
export const fogAt = (world: World, at: Vec3): number => {
  const top = fogTop(world, at.x, at.z);
  if (top === undefined) return 0;
  // The last of it is thin as well as low.
  return clamp01((top - at.y) / SOFT) * clamp01(world.state(Fog).deep / 10);
};

/** Condition: a morning with fog that has not lifted yet. */
export const foggy = (world: World): boolean => world.state(Fog).deep > 12 && hourOf(world) < 10;

declare module '#kernel/events.ts' {
  interface GameCommands {
    /** Holds the fog at a depth, or lets it go by the morning again. For tools and tests. */
    'fog:hold': { deep: number | null };
  }
}
