import { defineSim } from '#kernel/index.ts';
import { AIRFRAMES } from '#features/flight/api.ts';
import { SHAPES } from '#features/physics/api.ts';
import { Coats } from './api.ts';
import { HERON } from './numbers.ts';

export default defineSim({
  id: 'heron',
  requires: ['flight'],
  components: [Coats],
  content: [
    AIRFRAMES.entry('heron', HERON),
    SHAPES.entry('heron', (r) => [
      r.ColliderDesc.roundCuboid(0.85, 0.65, 2.1, 0.2).setTranslation(0, -0.2, -1.1).setFriction(0.6),
      r.ColliderDesc.cuboid(0.6, 0.32, 1.7).setTranslation(0, 0.85, 0.5).setFriction(0.6),
      r.ColliderDesc.capsule(2.9, 0.3)
        .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
        .setTranslation(0, 0.25, 4.6)
        .setFriction(0.5),
      r.ColliderDesc.cuboid(0.12, 0.7, 0.5).setTranslation(0, 0.9, 7.9).setFriction(0.5),
    ]),
  ],
});
