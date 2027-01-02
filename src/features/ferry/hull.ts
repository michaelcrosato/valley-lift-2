import { vec3, type ContentEntry } from '#kernel/index.ts';
import { LOADS } from '#features/hook/api.ts';
import { SHAPES } from '#features/physics/api.ts';
import { look } from './look.ts';

/** What the ferry is called among the loads, the shapes and the models. */
export const FERRY = 'ferry';

/**
 * A flat box of larch boards with a ramp at either end, for a cart and the horse before it. Its bottom is flat in the
 * middle and comes up under the ramps. Metres. As assets/places/slung.py has it.
 */
export const HULL = {
  wide: 2.8,
  /** How far from the middle its flat bottom goes, and the ends of it, and how high those are. */
  flat: 2.35,
  end: 3.2,
  rises: 0.24,
  /** What one stands on, what keeps the water out at the sides, and the ramp that stands up at either end. */
  deck: 0.14,
  sides: 0.46,
  ramp: 0.66,
} as const;

/** Corners of half of it: how far out, how high, how far along. */
const half = (x: number): number[] =>
  [-1, 1].flatMap((end) => [
    ...[x * 0.96, 0, end * HULL.flat],
    ...[x, HULL.rises, end * HULL.end],
    ...[x, HULL.sides - 0.06, end * HULL.end],
  ]);

export const load: readonly ContentEntry[] = [
  SHAPES.entry(FERRY, ({ ColliderDesc, CoefficientCombineRule }) => {
    const box = ColliderDesc.convexHull(new Float32Array([-1, 1].flatMap((s) => half((s * HULL.wide) / 2))));
    // Round stones roll away under wet wood, whatever they do under a boot.
    return box ? [box.setFriction(0.3).setFrictionCombineRule(CoefficientCombineRule.Min)] : [];
  }),
  LOADS.entry(FERRY, {
    mass: 2050,
    inertia: vec3(7400, 8800, 2100),
    com: vec3(0, 0.3, 0),
    shape: FERRY,
    feet: [-1, 1].flatMap((x) => [-1, 1].map((z) => vec3((x * 0.96 * HULL.wide) / 2, 0, z * HULL.flat))),
    eye: vec3(0, 0.5, -HULL.end),
    line: 14,
    drag: 9,
    hull: { wide: HULL.wide, long: 5.8, deck: HULL.deck, sides: HULL.sides, bow: HULL.ramp },
    // Twenty metres of hemp give where a wire would not. It is a boat, and nobody lifts it.
    stiff: 30,
    look,
  }),
];
