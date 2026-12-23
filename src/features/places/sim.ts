import { defineSim, headingToQuat } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { Physics } from '#features/physics/api.ts';
import { PLACES } from './api.ts';

export default defineSim({
  id: 'places',
  requires: ['physics', 'ground'],
  setup(world) {
    const physics = world.use(Physics);
    const { ColliderDesc } = physics.rapier;
    const ground = world.use(Ground);
    for (const place of world.content(PLACES).values()) {
      const base = ground.height(place.x, place.z);
      for (const { kind, x, z, turn, size } of place.solids ?? []) {
        const [w, h, l] = size;
        const at = fromSite(place, x, z);
        physics.addSolid(kind, [
          ColliderDesc.cuboid(w / 2, h / 2, l / 2)
            .setTranslation(at.x, base + h / 2, at.z)
            .setRotation(headingToQuat(place.heading + (turn * Math.PI) / 180))
            .setFriction(0.7),
        ]);
      }
    }
  },
});
