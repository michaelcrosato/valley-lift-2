import { headingToQuat, vec3 } from '#kernel/index.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { Plume, puffsFor, smoke } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { BRIDGE } from './bridge.ts';

export default defineView({
  id: 'narrows',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/bridge.glb')]);
    const { root, part } = solids.build(file, { reach: { near: true, mid: true, far: true } });
    root.position.set(BRIDGE.x, 0, BRIDGE.z);
    root.quaternion.copy(headingToQuat(BRIDGE.heading));
    root.updateMatrixWorld();
    stage.scene.add(root);

    // Ylva's soup.
    const pot = root.localToWorld(part('smoke-soup').position.clone());
    const air = vec3();
    const o = { warm: 1.1, size: 2.2, life: 5, thick: 0.12, colour: [0.62, 0.62, 0.64] } as const;
    const plume = new Plume(puffsFor(stage), {
      rate: 4,
      life: o.life,
      reach: 500,
      make: (chance) => smoke(chance, pot, windAt(air, ctx.sim.world, pot), o),
    });
    return {
      frame({ dt }) {
        plume.frame(dt, stage.camera.position.distanceTo(pot));
      },
    };
  },
});
