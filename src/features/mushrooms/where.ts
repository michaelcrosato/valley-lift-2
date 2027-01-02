import { type Rng, wrapAngle, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import type { Place } from '#features/places/api.ts';
import type { Circle, Hint, Nook, Outing, Side } from './api.ts';

/** How wide the circle is at first and after each hint, metres. The last one is a pin. */
const WIDE = [420, 240, 120, 0] as const;
/** After so many seconds of looking somebody remembers the next thing. */
export const REMEMBERS = [130, 250, 400] as const;
/** So much higher or lower than the town counts as up or down, metres. */
const [UP, DOWN] = [22, -10] as const;

const SIDES: readonly Side[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const sideOf = (x: number, z: number): Side =>
  SIDES[(Math.round(Math.atan2(x, -z) / (Math.PI / 4)) + 8) % 8]!;

/** She is never in the middle of one, or whoever flies straight there would have her. */
export const circlesFor = (rng: Rng, { field }: Nook): Circle[] => {
  const way = rng.range(-Math.PI, Math.PI);
  const beside = (r: number, turn: number, share: number): Circle => {
    const h = wrapAngle(way + turn);
    return { x: field.x + Math.sin(h) * share * r, z: field.z - Math.cos(h) * share * r, r };
  };
  const [wide, less, small, pin] = WIDE;
  return [
    beside(wide, rng.range(-0.6, 0.6), rng.range(0.4, 0.55)),
    beside(less, 0, rng.range(0.25, 0.45)),
    beside(small, rng.range(-2, 2), rng.range(0.15, 0.5)),
    { ...field, r: pin },
  ];
};

export const circleOf = (out: Outing): Circle => out.circles[out.known]!;

/** What they remember in the town that makes the circle as small as the next one is. All of it is true. */
export const hintFor = (world: World, out: Outing, town: Place): Hint => {
  const next = out.known + 1;
  if (next === 1) {
    const [a, b] = [out.circles[0]!, out.circles[1]!];
    return { about: 'side', side: sideOf(b.x - a.x, b.z - a.z) };
  }
  if (next === 2) {
    const ground = world.use(Ground);
    const { x, z } = out.nook.field;
    const above = ground.height(x, z) - ground.height(town.x, town.z);
    return { about: 'hill', hill: above > UP ? 'up' : above < DOWN ? 'down' : 'level' };
  }
  return { about: 'spot' };
};
