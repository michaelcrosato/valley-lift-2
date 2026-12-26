/** The ladder goes from the cart to the pole and back without a jump, and never through the ground. */
import { beforeAll, describe, expect, it } from 'vitest';
import { dist3, lerp, rotate3, vec3, type Vec3, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { Telegraph } from '#features/telegraph/api.ts';
import { allFeatures, only, startSim } from '../../../../tests/support/headless.ts';
import type { Does } from '../api.ts';
import { besideCart, cartAt } from '../cart.ts';
import { roadAt } from '../road.ts';
import { HALF, onLadder, stopAt, wayOut, type Ladder } from '../stops.ts';
import { ladderAt, unfolds, type LadderAt, type Stands } from './ladder.ts';

let world: World;
beforeAll(async () => {
  ({ world } = await startSim(only(await allFeatures(), 'lineside')));
});

/** The lower and the upper end of it, as long as it is at that moment. */
const ends = ({ p, q, slid }: LadderAt): readonly [Vec3, Vec3] => {
  const up = rotate3(vec3(), q, vec3(0, HALF + slid, 0));
  return [vec3(p.x, p.y, p.z), vec3(p.x + up.x, p.y + up.y, p.z + up.z)];
};
const apart = (a: LadderAt, b: LadderAt): number => {
  const [one, two] = [ends(a), ends(b)];
  return Math.max(dist3(one[0], two[0]), dist3(one[1], two[1]));
};

interface Pole {
  readonly ladder: Ladder;
  readonly cart: Stands & { readonly along: number };
  /** Where he stands beside the cart. */
  readonly beside: { readonly x: number; readonly z: number };
}
const poleAt = (pole: number): Pole => {
  const { ladder, s, off } = stopAt(world, pole);
  const data = { s, off, heading: roadAt(s).heading, rolled: 0 };
  const { x, z, y, heading } = cartAt(data);
  const beside = besideCart(data, ladder.stand);
  const at = vec3(x, y ?? world.use(Ground).height(x, z), z);
  return { ladder, beside, cart: { at, heading, along: beside.along } };
};

/** Everything he does with it at a pole, and where he stands at the beginning and at the end of that. */
const steps = (pole: number): { at: (does: Does, share: number) => LadderAt; all: readonly Does[] } => {
  const ground = world.use(Ground);
  const { ladder, cart, beside } = poleAt(pole);
  const stands = ({ x, z }: { x: number; z: number }, heading: number): Stands => ({
    at: vec3(x, ground.height(x, z), z),
    heading,
  });
  const [here, back, there] = [
    stands(beside, cart.along),
    stands(ladder.back, ladder.heading),
    stands(ladder.stand, ladder.heading),
  ];
  /** From where to where he goes meanwhile. */
  const goes: Partial<Record<Does, readonly [Stands, Stands]>> = {
    takes: [here, here],
    brings: [here, back],
    leans: [back, there],
    slides: [there, there],
    climbs: [there, there],
    lowers: [there, there],
    lifts: [there, back],
    returns: [back, here],
    stows: [here, here],
  };
  return {
    all: Object.keys(goes) as Does[],
    at(does, share) {
      const [from, to] = goes[does]!;
      const [x, z] = [lerp(from.at.x, to.at.x, share), lerp(from.at.z, to.at.z, share)];
      return ladderAt(does, share, cart, stands({ x, z }, share < 0.5 ? from.heading : to.heading), ladder);
    },
  };
};
const poles = (): number[] => [112, ...wayOut(world).map((l) => l.pole)].filter((_, i) => i % 6 < 2);

describe('the ladder', () => {
  it('goes from one step to the next without a jump, at every pole', () => {
    for (const pole of poles()) {
      const { at, all } = steps(pole);
      const { cart, ladder } = poleAt(pole);
      const lies = ladderAt('rolls', 0, cart, cart, ladder);
      expect(apart(at('takes', 0), lies), `cart at ${pole}`).toBeLessThan(0.01);
      expect(apart(at('stows', 1), lies), `cart at ${pole}`).toBeLessThan(0.01);
      for (const [i, does] of all.entries()) {
        const then = all[i + 1];
        if (then) expect(apart(at(does, 1), at(then, 0)), `${does}, ${then} at ${pole}`).toBeLessThan(0.02);
      }
    }
  });

  it('moves evenly, and stays above the ground', () => {
    const ground = world.use(Ground);
    for (const pole of poles()) {
      const { at } = steps(pole);
      for (const does of ['takes', 'leans', 'slides', 'lowers', 'lifts', 'stows'] as const) {
        let was = at(does, 0);
        for (let k = 1; k <= 60; k++) {
          const now = at(does, k / 60);
          // He turns with it on his shoulder at half time, which people/view.ts does slowly.
          expect(apart(was, now), `${does} at ${pole}, ${k}`).toBeLessThan(0.75);
          was = now;
          for (const end of ends(now))
            expect(end.y - ground.height(end.x, end.z), `${does} at ${pole}, ${k}`).toBeGreaterThan(-0.3);
        }
      }
    }
  });

  it('stands on the ground, leans on the pole, and is as long as it can be', () => {
    const ground = world.use(Ground);
    const { line } = world.use(Telegraph);
    for (const { pole } of wayOut(world)) {
      const { ladder } = stopAt(world, pole);
      const now = steps(pole).at('climbs', 0);
      const [foot, top] = ends(now);
      expect(foot.y).toBeCloseTo(ground.height(foot.x, foot.z), 2);
      // What sticks out over the point where it touches the pole is less than a rung.
      expect(Math.abs(dist3(foot, top) - ladder.long)).toBeLessThan(0.31);
      const p = line.poles[pole]!;
      const high = ladder.top.y - p.y;
      const up = Math.sqrt(1 - p.leanX ** 2 - p.leanZ ** 2);
      const from = Math.hypot(
        ladder.top.x - p.x - (p.leanX * high) / up,
        ladder.top.z - p.z - (p.leanZ * high) / up,
      );
      expect(from).toBeLessThan(0.3);
      // On the topmost rung he uses, what he works on is before his chest and not above his head.
      const { y } = onLadder(ladder, ladder.most);
      expect(ladder.pin.y - y).toBeGreaterThan(1.1);
      expect(ladder.pin.y - y).toBeLessThan(2);
    }
  });
});

it('unfolds a stool from a flat bundle to a seat', () => {
  expect(unfolds(1)).toEqual({ high: 1, deep: 1 });
  expect(unfolds(0).deep).toBeLessThan(0.1);
  expect(unfolds(0).high).toBeGreaterThan(1.2);
});
