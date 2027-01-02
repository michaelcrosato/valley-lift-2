import { vec3, wrapAngle, type Vec3, type World } from '#kernel/index.ts';
import { nearestRiver } from '#world/river.ts';
import { fromSite, toSite } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import type { Point } from '#features/people/api.ts';
import site from './site.json' with { type: 'json' };

/** Where everything about the ferry is. Her own axes look from Sorrel over to Teasel, and up the river is on the right. */

/** Who lives behind a bank. */
export const BANKS = ['teasel', 'sorrel'] as const;
export type Bank = (typeof BANKS)[number];
export const other = (at: Bank): Bank => (at === 'teasel' ? 'sorrel' : 'teasel');
/** Which way a bank is from the middle of the river. */
export const side = (at: Bank): -1 | 1 => (at === 'teasel' ? -1 : 1);

/** The heading of whoever looks over from Sorrel. */
export const ACROSS = site.heading;
export const own = (p: Point): Point => toSite(site, p.x, p.z);
export const spot = (x: number, z: number): Point => fromSite(site, x, z);
export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
/** The river there. */
export const LEVEL = nearestRiver(site.x, site.z).sample.level;

/** A post stands beside each landing, up the river from it, and the rope comes to so many metres above its foot. */
const POSTS = { x: 6.5, z: 21 } as const;
export const TALL = 1.75;
export const postAt = (at: Bank): Point => spot(POSTS.x, side(at) * POSTS.z);
export const topOf = (world: World, at: Bank): Vec3 => {
  const { x, z } = postAt(at);
  return vec3(x, world.use(Ground).height(x, z) + TALL, z);
};
/** Where somebody stands beside it to catch a rope, looking at the river, and where he is when he ties it. */
export const catcher = (at: Bank): Point & { heading: number } => ({
  ...spot(5.1, side(at) * 19.7),
  heading: at === 'teasel' ? wrapAngle(ACROSS + Math.PI - 0.5) : wrapAngle(ACROSS + 0.5),
});
export const knot = (at: Bank): Point & { heading: number } => ({
  ...spot(POSTS.x - 0.05, side(at) * (POSTS.z - 0.45)),
  heading: at === 'teasel' ? ACROSS : wrapAngle(ACROSS + Math.PI),
});
/** Before one goes aboard, and where one waits for somebody who comes over. Both look at the river. */
export const shore = (at: Bank): Point & { heading: number } => ({
  ...spot(0, side(at) * 18.7),
  heading: wrapAngle(at === 'teasel' ? ACROSS + Math.PI : ACROSS),
});
export const waiter = (at: Bank): Point & { heading: number } => ({
  ...spot(-1.2, side(at) * 20.9),
  heading: wrapAngle(at === 'teasel' ? ACROSS + Math.PI - 0.1 : ACROSS + 0.1),
});

/** Where the middle of her is when she lies at a bank with a ramp on it, and when she lies beside it. */
export const moored = (at: Bank): Point => spot(0, side(at) * 14.6);
export const beside = (at: Bank): Point => spot(1.4, side(at) * 15.1);
/** From there he can throw a rope that far. */
export const offing = (at: Bank): Point => spot(1.5, side(at) * 10.6);
export const THROWS = 14;
/** So long is the rope that one of them has had in his cellar. */
export const ROPE = 46;

/** The bank of gravel on which she has lain for four years, and which way, and where a helicopter has room beside her. */
export const STONES = { x: 742.8, z: -528.3, heading: 1.1, by: { x: 746.4, z: -541.7 } } as const;

/** The track down from Sorrel, starting where it leaves the road. */
export const TRACK: readonly Point[] = site.roads[0]!.points.map(([x, z]) => ({ x: x!, z: z! }));

/** Where somebody from Teasel comes out of the forest, and from how far off nobody makes out who that is, metres. */
export const MEADOW: Point = spot(-20, -251);
export const SMALL = 190;
/** Where one steps on her and off her at either end, and how high one lifts one's feet for it. */
export const END = 2.5;
export const STEP = 0.1;
