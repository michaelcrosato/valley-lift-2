import { hash2, headingToQuat, type World } from '#kernel/index.ts';
import { Ground, type Standing } from '#features/ground/api.ts';
import { FOOTING } from '#features/larkspur/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { stacked } from './api.ts';

/** The glass has been waiting on what a tower was to stand on, among nettles: two rows of six crates, so far apart, metres. */
const APART = { x: 0.5, z: 1.14 } as const;
const ROWS = 2;
const COLUMNS = 6;
/** One crate, as far as somebody who flies into it can tell. */
const CRATE = { wide: 0.42, tall: 0.95, long: 0.98 } as const;
/** Whoever is further off does not run into it. */
const NEAR = 60;

interface At {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
}

/** The middle of it, on top. */
const footing = (world: World): At => {
  const { x, z, heading } = standAt(world.define(PLACES, HOME), FOOTING);
  return { x, y: world.use(Ground).height(x, z) + FOOTING.high, z, heading };
};
const beside = ({ x, y, z, heading }: At, right: number, back: number, turn = 0): At => ({
  x: x + Math.cos(heading) * right - Math.sin(heading) * back,
  y,
  z: z + Math.sin(heading) * right + Math.cos(heading) * back,
  heading: heading + turn,
});

/** The crates nobody has asked for yet. Those that go first are the last. */
export const stack = (world: World): At[] => {
  const middle = footing(world);
  return Array.from({ length: stacked(world) }, (_, i) => {
    // Somebody was in a hurry when they put them down.
    const [a, b, c] = [271, 272, 273].map((seed) => hash2(i, 0, seed) - 0.5) as [number, number, number];
    const column = Math.floor(i / ROWS) - (COLUMNS - 1) / 2;
    const row = (i % ROWS) - (ROWS - 1) / 2;
    return beside(middle, column * APART.x + a * 0.05, row * APART.z + b * 0.1, c * 0.1);
  });
};

/** All of them as one box, which is solid while something flies near. */
export const standing = (world: World, x: number, z: number): Standing[] => {
  const middle = footing(world);
  if (Math.hypot(middle.x - x, middle.z - z) > NEAR) return [];
  const count = stacked(world);
  if (count === 0) return [];
  const columns = Math.ceil(count / ROWS);
  const at = beside(middle, ((columns - COLUMNS) / 2) * APART.x, 0);
  const wide = (columns - 1) * APART.x + CRATE.wide;
  const long = APART.z + CRATE.long;
  return [
    {
      key: `glass-${String(count)}`,
      kind: 'prop',
      shapes: ({ ColliderDesc }) => [
        ColliderDesc.cuboid(wide / 2, CRATE.tall / 2, long / 2)
          .setTranslation(at.x, at.y + CRATE.tall / 2, at.z)
          .setRotation(headingToQuat(at.heading)),
      ],
    },
  ];
};
