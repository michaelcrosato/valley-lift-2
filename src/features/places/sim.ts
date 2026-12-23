import { defineSim, quat, rotate3, vec3 } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { Physics } from '#features/physics/api.ts';
import { siteQuat } from '#world/site.ts';
import { PLACES } from './api.ts';

export default defineSim({
  id: 'places',
  requires: ['physics', 'ground'],
  setup(world) {
    const physics = world.use(Physics);
    const ground = world.use(Ground);
    for (const place of world.content(PLACES).values()) {
      const turn = siteQuat(place);
      const base = ground.height(place.x, place.z);
      for (const { kind, shape } of place.solids?.(physics.rapier) ?? []) {
        // Shapes are given in the pad's axes. Turn them to the world's.
        const at = rotate3(vec3(), turn, shape.translation);
        const r = shape.rotation;
        const q = quat(
          turn.w * r.x + turn.x * r.w + turn.y * r.z - turn.z * r.y,
          turn.w * r.y - turn.x * r.z + turn.y * r.w + turn.z * r.x,
          turn.w * r.z + turn.x * r.y - turn.y * r.x + turn.z * r.w,
          turn.w * r.w - turn.x * r.x - turn.y * r.y - turn.z * r.z,
        );
        physics.addSolid(kind, [
          shape.setTranslation(place.x + at.x, base + at.y, place.z + at.z).setRotation(q),
        ]);
      }
    }
  },
});
