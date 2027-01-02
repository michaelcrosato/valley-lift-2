import type { World } from '#kernel/index.ts';
import { cartAt, depot, leftIn, PALLET, type Crate } from '#features/cargo/api.ts';
import { gapTo, type Errand, type Point, type Wall } from '#features/people/api.ts';
import { PLACES, standAt, type Place } from '#features/places/api.ts';
import { BOARDED } from '#features/sorrel/api.ts';
import { GLASS, TOWN } from './api.ts';

/** Where people stand to work on a window, where the panes come from, and where to watch them from. */

/** So far from the wall one works on it, metres. */
const BEFORE = 0.42;
/** Whoever waits for their turn stands so far to one side of it, and so far out. */
const ASIDE = { along: 1.3, out: 0.85 } as const;
/** They need so much room there, and whoever watches from further off so much. */
const ROOM = 0.35;
const CLEAR = 0.7;
/** How far off one watches a wall, the best first. */
const OFF = [6.2, 5.4, 4.6, 3.8, 3.2] as const;
/** Behind the first of them there is somebody to be seen, so one stands right before it, and closer. */
const CLOSE = [3.9, 3.4, 4.6] as const;
/** The crate stands on edge, like the panes in it. One takes them out over one of its long sides. */
const CRATE = { wide: 0.42, long: 0.98 } as const;
const BESIDE = CRATE.wide / 2 + 0.34;

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);

const town = (world: World): Place => world.define(PLACES, TOWN);
/** How many windows there are for it. */
export const WINDOWS = BOARDED.length;

/** The middle of a window on the face of its wall, and which way it looks. */
export const windowAt = (world: World, i: number): Errand =>
  standAt(town(world), BOARDED[Math.min(i, WINDOWS - 1)]!);

/** A spot before it: so far out, and so far along the wall. Whoever stands there looks at it. */
const near = (at: Errand, out: number, along: number): Errand => {
  const [s, c] = [Math.sin(at.heading), Math.cos(at.heading)];
  const spot = { x: at.x + s * out + c * along, z: at.z - c * out + s * along };
  return { ...spot, heading: along === 0 ? at.heading + Math.PI : toward(spot, at) };
};
export const before = (world: World, i: number): Errand => near(windowAt(world, i), BEFORE, 0);

/** What never changes there: on which side of each of them somebody can wait, and where one watches it from. */
interface Spots {
  readonly side: -1 | 1;
  readonly seen: Point | undefined;
}
const spots = new WeakMap<Place, readonly Spots[]>();
const spotsOf = (world: World, i: number): Spots => {
  const place = town(world);
  let all = spots.get(place);
  if (!all) {
    const walls: Wall[] = (place.solids ?? []).map((b) => ({
      ...standAt(place, b),
      wide: b.size[0],
      long: b.size[2],
    }));
    const free = (p: Point, room: number): boolean => walls.every((w) => gapTo(w, p) > room);
    all = BOARDED.map((b, n) => {
      const at = windowAt(world, n);
      // All that are in the same wall are watched from one spot, or the picture would come and go with each of them.
      const wall = BOARDED.flatMap((q, k) =>
        k === n || (n > 0 && k > 0 && q.turn === b.turn && Math.hypot(q.x - b.x, q.z - b.z) < 9)
          ? [windowAt(world, k)]
          : [],
      );
      const middle = {
        x: wall.reduce((sum, q) => sum + q.x, 0) / wall.length,
        z: wall.reduce((sum, q) => sum + q.z, 0) / wall.length,
        heading: at.heading,
      };
      return {
        side: free(near(at, ASIDE.out, ASIDE.along), ROOM) ? 1 : -1,
        seen: (n > 0 ? OFF : CLOSE)
          .flatMap((out) => [0, 1.5, -1.5, 3, -3].map((along) => near(middle, out, along)))
          .find((p) => free(p, CLEAR)),
      };
    });
    spots.set(place, all);
  }
  return all[Math.min(i, WINDOWS - 1)]!;
};
export const aside = (world: World, i: number): Errand =>
  near(windowAt(world, i), ASIDE.out, ASIDE.along * spotsOf(world, i).side);
export const seenFrom = (world: World, i: number): Point | undefined => spotsOf(world, i).seen;

/** The crates that have been put down there, and how many panes stand in all of them. */
export const crates = (world: World): Crate[] =>
  depot(world, TOWN).filter((c) => c.kind === GLASS && c.to === TOWN && 'x' in c.at);
export const panes = (world: World): number => crates(world).reduce((n, c) => n + leftIn(world, c), 0);
/** The one he takes the next pane out of: first whatever has been begun. */
export const nextCrate = (world: World): Crate | undefined =>
  crates(world)
    .filter((c) => leftIn(world, c) > 0)
    .sort((a, b) => leftIn(world, a) - leftIn(world, b) || a.id - b.id)[0];

/** Where one stands for that: on the side with more room. */
export const besideCrate = (world: World, { id, at }: Crate): Errand | undefined => {
  if (!('x' in at)) return undefined;
  const place = town(world);
  const cart = place.freight && !cartAt(world, TOWN).round ? standAt(place, place.freight) : undefined;
  const things: Wall[] = [
    ...depot(world, TOWN).flatMap((c) =>
      c.id !== id && 'x' in c.at ? [{ ...c.at, ...(c.kind === GLASS ? CRATE : PALLET) }] : [],
    ),
    ...(cart ? [{ ...cart, wide: 1.1, long: 2 }] : []),
  ];
  const [right, left] = ([1, -1] as const).map((s) => {
    const spot = {
      x: at.x + Math.cos(at.heading) * s * BESIDE,
      z: at.z + Math.sin(at.heading) * s * BESIDE,
    };
    return {
      spot: { ...spot, heading: toward(spot, at) },
      room: Math.min(2, ...things.map((t) => gapTo(t, spot))),
    };
  }) as [{ spot: Errand; room: number }, { spot: Errand; room: number }];
  return right.room >= left.room ? right.spot : left.spot;
};
