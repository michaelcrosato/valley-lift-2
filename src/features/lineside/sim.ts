import { defineSim, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/clock/api.ts';
import '#features/countryside/api.ts';
import { Ground, STANDING } from '#features/ground/api.ts';
import { findPerson, ROUND, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { STRANDS } from '#features/telegraph/api.ts';
import { Lineside, type Does } from './api.ts';
import { cutOnBridge, onBridge } from './bridge.ts';
import { campSolid, campWalls, inCamp } from './camp.ts';
import { cartAt, cartSolid, cartWall } from './cart.ts';
import { catchUp, findCart } from './hours.ts';
import { move } from './moves.ts';
import { says } from './says.ts';
import { trunks } from './stops.ts';
import { watchFrom } from './watch.ts';
import { going, HE, layPoles, work } from './work.ts';

/** People walk round trees too, near his cart. */
const NEAR = 60;
const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const RESTS: readonly Does[] = ['rests', 'sleeps'];
/** Between him on his stool and his fire, and how much lower than his chest. */
const HEARTH = { x: 0.35, z: -1.5, up: -0.4 } as const;

/**
 * With the wire across the gap Emil has work to do: from the bridge he goes out along the valley road on the far bank and
 * joins up the telegraph pole by pole, with a cart, a ladder and two pairs of pliers. He does it by daylight and by
 * himself, whether you watch or not.
 */
export default defineSim({
  id: 'lineside',
  requires: [
    ...['wire', 'telegraph', 'people', 'narrows', 'ground', 'physics', 'flight', 'clock', 'countryside'],
    ...['showers', 'jobs', 'talk', 'places'],
  ],
  states: [Lineside],
  systems: [
    { id: 'lineside.work', phase: 'decide', every: 0.1, run: work },
    { id: 'lineside.move', phase: 'react', after: ['people.walk'], run: move },
    {
      id: 'lineside.poles',
      phase: 'story',
      every: 5,
      run(world) {
        if (going(world)) layPoles(world);
      },
    },
  ],
  start: findCart,
  resume: findCart,
  on: {
    'clock:passed'({ hours }, world) {
      catchUp(world, hours);
    },
    'telegraph:cut'({ id }, world) {
      cutOnBridge(world, id);
    },
  },
  content: [
    STRANDS.entry('bridge', onBridge),
    ROUND.entry('lineside', (world: World, from: Point, to: Point) => {
      const s = world.state(Lineside);
      if (!s.cart || s.does === 'rolls') return [];
      const at = cartAt(s.cart);
      if (far(at, from) > NEAR || far(at, to) > NEAR) return [];
      return [cartWall(s.cart), ...campWalls(s), ...trunks(world, from, to)];
    }),
    STANDING.entry('lineside', (world, x, z) => {
      const { cart, camp, does, pitched } = world.state(Lineside);
      if (!cart || far(cartAt(cart), { x, z }) > 40) return [];
      return [
        ...(does === 'rolls' ? [] : [cartSolid(world, cart)]),
        ...(camp && pitched ? [campSolid(world, camp)] : []),
      ];
    }),
    SIGHTS.entry('lineside', (world, craft) => {
      const s = world.state(Lineside);
      const p = findPerson(world, HE);
      if (p?.busy !== 'lineside') return undefined;
      const from = watchFrom(world, s, world.need(craft, Body).p);
      if (s.camp && RESTS.includes(s.does)) return from && { ...inCamp(s.camp, HEARTH), up: HEARTH.up, from };
      const up = p.y === null ? 0 : p.y - world.use(Ground).top(p.x, p.z, p.y);
      return { x: p.x, z: p.z, up, ...(from && { from }) };
    }),
    ...says,
  ],
});
