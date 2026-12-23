import { defineSim } from '#kernel/index.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { Physics } from '#features/physics/api.ts';
import { BRIDGE, inBridge, PIECES } from './bridge.ts';

export default defineSim({
  id: 'narrows',
  requires: ['physics'],
  content: [LANDMARKS.entry('six-arch', { x: BRIDGE.x, z: BRIDGE.z, radius: 230, below: BRIDGE.deck + 90 })],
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
});
