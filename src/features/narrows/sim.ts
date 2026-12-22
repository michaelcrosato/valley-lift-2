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
      PIECES.map(({ y, z, size: [w, h, d] }) => {
        const spot = inBridge(0, z);
        const a = -BRIDGE.heading / 2;
        return physics.rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(spot.x, y, spot.z)
          .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
      }),
    );
  },
  systems: [{ id: 'narrows.watch', phase: 'react', every: 0.25, run: watch }],
});
