import { defineState, type World } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Person } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, type Place } from '#features/places/api.ts';
import { spotOn, STRUCK, type Loose } from './sheets.ts';

/** Steel sheets of the pad at the camp that have come off their pegs, and who is seeing to them. */
export const Matting = defineState<{
  loose: Loose[];
  job: { readonly who: string; readonly sheet: number; next: number } | null;
}>('matting', () => ({ loose: [], job: null }));

/** Where they lie. */
export const padOf = (world: World): Place => world.define(PLACES, HOME);

/** Skids are so wide, and somebody's boot covers so much. */
const SKID = 0.3;
const BOOT = 0.35;

/** Metres of room over the loose end of a sheet: a skid on it or somebody's boots press it flat. */
export const roomOver = (world: World, l: Loose): number => {
  const pad = padOf(world);
  const spots = [0.55, 0.7, 0.85, 1].map((s) => spotOn(l, s, 0, l.high));
  let room = Infinity;
  for (const [, c, b] of world.query(Craft, Body)) {
    if (c.read.height > 0.6 || Math.hypot(b.p.x - pad.x, b.p.z - pad.z) > 14) continue;
    const { points } = world.define(AIRFRAMES, c.airframe).skids;
    const [front, back] = [Math.min(...points.map((p) => p.z)), Math.max(...points.map((p) => p.z))];
    const wide = Math.max(...points.map((p) => p.x));
    const own = { ...toSite(pad, b.p.x, b.p.z), heading: c.read.heading - pad.heading };
    for (const s of spots) {
      const at = toSite(own, s.x, s.z);
      if (Math.abs(Math.abs(at.x) - wide) < SKID && at.z > front - SKID && at.z < back + SKID)
        room = Math.min(room, Math.max(0, c.read.height));
    }
  }
  for (const [, p] of world.query(Person)) {
    if (p.aboard || p.y !== null || Math.hypot(p.x - pad.x, p.z - pad.z) > 11) continue;
    const at = toSite(pad, p.x, p.z);
    if (spots.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < BOOT)) room = 0;
  }
  return room;
};

/** Where the hammer hits it. */
export const struckAt = (l: Loose): { x: number; y: number; z: number } => spotOn(l, STRUCK, 0, l.high);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** A landing has torn so many sheets off their pegs. The spot is where the nearest of them is, in the world. */
    'matting:loose': { many: number; speed: number; x: number; y: number; z: number };
    /** A blow of the hammer on one of them, and how high it still stands. */
    'matting:blow': { sheet: number; high: number; x: number; y: number; z: number };
    /** One of them lies flat again, and so many do not. */
    'matting:flat': { who: string; left: number };
  }
}
