import { headingToQuat, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Ground, type Standing } from '#features/ground/api.ts';
import { berth, Oil, rackAt, TOWN } from '#features/oil/api.ts';
import type { Errand, PersonData, Point, Wall } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { STREET } from './api.ts';

/** A lamp in the axes of Sorrel. `turn` is which way the bar points that one leans a ladder on, degrees. */
interface Post {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

/**
 * In the order in which they are lit: from Hedda's house round the square, and out to where the old street begins. They are
 * turned so that one sees the face of whoever lights them from the middle of the square.
 */
const LAMPS: readonly Post[] = [
  { x: -6.8, z: 24.7, turn: 24 },
  { x: 0.4, z: 39.8, turn: 63 },
  { x: 8.6, z: 42, turn: 38 },
  { x: 14.2, z: 37.4, turn: 16 },
  { x: 11.5, z: 28, turn: -9 },
  { x: 2.4, z: 17.4, turn: 77 },
  // On stakes, in a wide square that a pilot sees from far off, and so low that a rotor does not mind them.
  { x: -8.8, z: 10.8, turn: 32 },
  { x: 9.4, z: 9.6, turn: -48 },
  { x: 9.6, z: -9.6, turn: 41 },
  { x: -8.4, z: -9.4, turn: -36 },
];
/** Something heavy has backed into this one. */
const LAME: Post = { x: 16.8, z: 34.6, turn: 14 };

/** Metres from the ground to a flame on a post and on a stake. assets/places/lamplight.py has the same. */
export const FLAME = { post: 3.03, stake: 0.725 } as const;
/** From the middle of a lamp to whoever lights it: then the tip of their pole, or the match, is at its glass. */
const BEFORE = { post: 0.55, stake: 0.38 } as const;
/** How thick what stands there is, for people and for helicopters, and how tall. */
const THICK = { post: 0.2, stake: 0.12 } as const;
const TALL = 3.5;
const BENT = 2.3;
/** Nothing of it is solid while nobody flies this close, metres. */
const NEAR = 130;

/** The pole leans against Hedda's wall, past the end of the rack. In the axes of that: its foot, and who takes it. */
const LEANS = { x: -0.52, z: 3.3 } as const;
const TAKES = { x: 0.1, z: 3.3 } as const;
/** Across from where he stands at the first one. Whoever looks over from the square sees both their faces. */
const WATCHES = { x: -8.2, z: 23.2 } as const;
/** From the middle of a drum to whoever bends down to its tap, metres. */
const TAP = 1;

export const onStreet = (lamp: number): boolean => lamp < STREET;
/** They have got there, and look where they should. */
export const isAt = (p: PersonData, at: Errand): boolean =>
  p.way.length === 0 &&
  Math.hypot(p.x - at.x, p.z - at.z) < 0.2 &&
  Math.abs(wrapAngle(p.heading - at.heading)) < 0.2;

/** A lamp in the world. */
export const lampAt = (world: World, lamp: number): Errand =>
  standAt(world.define(PLACES, TOWN), LAMPS[lamp]!);
export const lameAt = (world: World): Errand => standAt(world.define(PLACES, TOWN), LAME);

export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);
const near = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Where somebody stands to light it: beside a post on the side on which they come from the last one, and outside the field. */
export const before = (world: World, lamp: number): Errand => {
  const at = lampAt(world, lamp);
  if (!onStreet(lamp)) {
    const middle = world.define(PLACES, TOWN);
    const heading = toward(at, middle);
    return { ...fromSite({ ...at, heading }, 0, BEFORE.stake), heading };
  }
  const from = lamp > 0 ? lampAt(world, lamp - 1) : poleAt(world).by;
  const [a, b] = [-1, 1].map((side) => {
    const p = fromSite(at, 0, side * BEFORE.post);
    return { ...p, heading: toward(p, at) };
  });
  return near(a!, from) < near(b!, from) ? a! : b!;
};

/** Where the pole leans while nobody has it, which way the wall is, and where one stands to take it. */
export const poleAt = (
  world: World,
): { readonly foot: Point; readonly wall: number; readonly by: Errand } => {
  const rack = rackAt(world);
  const wall = rack.heading - Math.PI / 2;
  return {
    foot: fromSite(rack, LEANS.x, LEANS.z),
    wall,
    by: { ...fromSite(rack, TAKES.x, TAKES.z), heading: wall },
  };
};
/** Before the tap. It is in the drum that lies nearest to the ramp. */
export const tapAt = (world: World): Errand => ({
  ...berth(world, Math.max(0, world.state(Oil).rack.length - 1), TAP),
  heading: rackAt(world).heading - Math.PI / 2,
});

/** Where his mother stands while he lights the first one. */
export const watchAt = (world: World): Errand => {
  const at = fromSite(world.define(PLACES, TOWN), WATCHES.x, WATCHES.z);
  return { ...at, heading: toward(at, lampAt(world, 0)) };
};

/** People walk round all of them. */
export const walls = (world: World): Wall[] => [
  ...LAMPS.map((_, i) => ({ ...lampAt(world, i), ...across(onStreet(i) ? THICK.post : THICK.stake) })),
  { ...lameAt(world), ...across(THICK.post) },
];
const across = (thick: number): Pick<Wall, 'wide' | 'long'> => ({ wide: thick, long: thick });

/** And a helicopter had better. One of those on stakes only breaks. */
export const standing = (world: World, x: number, z: number): Standing[] => {
  if (near(world.define(PLACES, TOWN), { x, z }) > NEAR) return [];
  const ground = world.use(Ground);
  const posts = [
    ...LAMPS.slice(0, STREET).map((_, i) => ({ ...lampAt(world, i), tall: TALL })),
    { ...lameAt(world), tall: BENT },
  ];
  return posts.map(({ tall, ...at }, i) => ({
    key: `street-lamp-${String(i)}`,
    kind: 'prop' as const,
    shapes: ({ ColliderDesc }) => [
      ColliderDesc.cylinder(tall / 2, THICK.post / 2)
        .setTranslation(at.x, ground.height(at.x, at.z) + tall / 2, at.z)
        .setRotation(headingToQuat(at.heading)),
    ],
  }));
};
