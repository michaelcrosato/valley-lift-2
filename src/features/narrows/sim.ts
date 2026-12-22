import { defineSim, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body, Physics } from '#features/physics/api.ts';
import { BRIDGE, inBridge, PIECES } from './bridge.ts';
import { Narrows } from './api.ts';

/** Within this many metres of the bridge you are in the Narrows. */
const NEAR = 230;

const watch = (world: World): void => {
  const p = playerCraft(world);
  if (!p) return;
  const at = world.need(p.entity, Body).p;
  const s = world.state(Narrows);
  const inside = Math.hypot(at.x - BRIDGE.x, at.z - BRIDGE.z) < NEAR && at.y < BRIDGE.deck + 90;
  if (inside === s.inside) return;
  s.inside = inside;
  world.emit(inside ? 'narrows:in' : 'narrows:out', { craft: p.entity });
};

export default defineSim({
  id: 'narrows',
  requires: ['flight', 'physics'],
  states: [Narrows],
  setup(world) {
    const physics = world.use(Physics);
    physics.addSolid(
      'building',
      PIECES.map(({ x, y, z, size: [w, h, d], lean = 0 }) => {
        const spot = inBridge(x, z);
        const a = -BRIDGE.heading / 2;
        const l = lean / 2;
        // Turn to lie along the road, then lean along it.
        return physics.rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(spot.x, y, spot.z)
          .setRotation({
            x: Math.cos(a) * Math.sin(l),
            y: Math.sin(a) * Math.cos(l),
            z: -Math.sin(a) * Math.sin(l),
            w: Math.cos(a) * Math.cos(l),
          });
      }),
    );
  },
  systems: [{ id: 'narrows.watch', phase: 'react', every: 0.25, run: watch }],
});
