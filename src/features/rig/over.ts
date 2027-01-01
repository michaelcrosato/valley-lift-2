import {
  approach,
  clamp,
  dist3,
  quatToHeading,
  TICK,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { AIRFRAMES, Craft, parkedHeight } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { hookOf, loadOf, type SlungData } from '#features/hook/api.ts';
import { handOf, TIP, type PersonData, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';

/** What they would have the pilot do, who sees nothing of what is right below. */
export type Wish = 'lower' | 'higher' | 'still' | 'ahead' | 'back' | 'left' | 'right';

/** With a pole they get a ring into a hook that is between so many metres and so many above what they stand on. */
export const HIGH = [2.1, 3.35] as const;
/** So many metres from where the pole stood they follow a hook. */
export const STRETCH = 2;
/** Faster than this nobody gets a ring into a hook. */
export const STILL = 0.8;
/** So many seconds they need with both of them still, the ring and the hook. */
export const TAKES = 0.8;
/** From the fork at the end of a pole up to the top of the ring that hangs on it. */
export const NECK = 0.12;
/** How high the tip is while somebody only holds on to it, and before a helicopter is overhead. */
export const RESTS = 1.9;
const READY = 2.6;
/** Metres from which they hold it up, and how high above the ground. Further off they only look. */
const COMES = { away: 32, high: 26 } as const;
/** Metres at which the ring is as good as in the hook, and how fast the pole goes up and down, m/s. */
const TOUCHES = 0.22;
const RISES = 1.7;

/** A helicopter in the air with nothing on its hook. */
export interface Above {
  readonly craft: Entity;
  readonly hook: Vec3;
  /** Metres from there to here along the ground, how high the hook is above it, and the skids. */
  readonly away: number;
  readonly high: number;
  readonly skids: number;
  /** m/s along the ground, and up. */
  readonly speed: number;
  readonly climb: number;
}
/** The closest one to a spot, where somebody stands so high above the sea. */
export const above = (
  world: World,
  at: Point,
  y = world.use(Ground).height(at.x, at.z),
): Above | undefined => {
  let best: Above | undefined;
  for (const [craft, c, b] of world.query(Craft, Body)) {
    if (c.wrecked || c.read.landed || loadOf(world, craft)) continue;
    const hook = hookOf(vec3(), world, craft, b);
    if (!hook) continue;
    const away = Math.hypot(hook.x - at.x, hook.z - at.z);
    if (best && best.away <= away) continue;
    const skids = b.p.y - parkedHeight(world.define(AIRFRAMES, c.airframe)) - y;
    best = {
      ...{ craft, hook, away, high: hook.y - y, skids },
      ...{ speed: Math.hypot(b.v.x, b.v.z), climb: b.v.y },
    };
  }
  return best;
};

/** What the pilot would have to do for the hook to come to that spot, and by how much. */
export const wish = (world: World, stand: Point, c: Above): { what: Wish; by: number } | undefined => {
  const heading = quatToHeading(world.need(c.craft, Body).q);
  const own = toSite({ x: c.hook.x, z: c.hook.z, heading }, stand.x, stand.z);
  if (c.away > STRETCH) {
    const { v } = world.need(c.craft, Body);
    const comes = ((stand.x - c.hook.x) * v.x + (stand.z - c.hook.z) * v.z) / c.away;
    if (comes > 0.5) return undefined;
    return Math.abs(own.x) > Math.abs(own.z)
      ? { what: own.x > 0 ? 'right' : 'left', by: Math.abs(own.x) }
      : { what: own.z < 0 ? 'ahead' : 'back', by: Math.abs(own.z) };
  }
  if (c.high > HIGH[1]) return c.climb < -0.2 ? undefined : { what: 'lower', by: c.high - HIGH[1] };
  if (c.high < HIGH[0]) return c.climb > 0.2 ? undefined : { what: 'higher', by: HIGH[0] - c.high };
  return c.speed > STILL ? { what: 'still', by: c.speed } : undefined;
};

/**
 * One moment of holding a ring up to a hook, by somebody who stands so high above the sea. For so many seconds it has been
 * there now.
 */
export const holdUp = (
  p: PersonData,
  slung: SlungData,
  y: number,
  c: Above | undefined,
  on: number,
): number => {
  const over = c !== undefined && c.away < STRETCH + 0.8;
  const want = over
    ? clamp(c.hook.y - y - NECK, HIGH[0] - NECK, HIGH[1] - NECK)
    : c && c.away < COMES.away && c.high < COMES.high
      ? READY
      : RESTS;
  if (p.works) p.works.high = approach(p.works.high, want, RISES * TICK);
  const high = p.works?.high ?? RESTS;
  const tip = handOf(p, y, { x: TIP.x, y: 0, z: TIP.z });
  slung.ring = { x: tip.x, y: y + high + NECK, z: tip.z };
  const touches = c !== undefined && dist3(slung.ring, c.hook) < TOUCHES && c.speed < STILL * 1.5;
  return clamp(on + (touches ? TICK : -1.5 * TICK), 0, TAKES);
};

/** What is wrong, since when, and when that was last said. */
export interface Calls {
  wish?: { readonly what: Wish; readonly since: number };
  told?: number;
}
/** Seconds something has to be wrong until they say so, and until they say anything again. Metres from which they do. */
const SAYS = { after: 1.5, again: 5.5, away: 15 } as const;
/** What they say now, if anything: only what has been wrong for a while, and not over and over. Ask ten times a second. */
export const calls = (
  world: World,
  t: Calls,
  stand: Point,
  c: Above | undefined,
): { what: Wish; by: number } | undefined => {
  const w = c && c.away < SAYS.away ? wish(world, stand, c) : undefined;
  if (!c || !w) {
    delete t.wish;
    return undefined;
  }
  if (t.wish?.what !== w.what) t.wish = { what: w.what, since: world.time };
  if (world.time - t.wish.since < SAYS.after || world.time - (t.told ?? -Infinity) < SAYS.again)
    return undefined;
  t.told = world.time;
  return w;
};
