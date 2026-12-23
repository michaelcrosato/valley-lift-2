import { vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { Plume, puffsFor, smoke, type Puff } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';

export default defineView({
  id: 'sorrel',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/sorrel.glb')]);
    const place = world.content(PLACES).get('sorrel')!;
    const base = world.use(Ground).height(place.x, place.z);
    const { root, part } = solids.build(file, { reach: { near: true, mid: true, far: true } });
    root.position.copy(siteSpot(place, base));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);

    // Kitchen fires, and the signal pot that shows a pilot where to land and which way the wind blows.
    root.updateMatrixWorld();
    const puffs = puffsFor(stage);
    const air = vec3();
    const plume = (name: string, rate: number, o: Parameters<typeof smoke>[3], reach: number) => {
      const at = root.localToWorld(part(name).position.clone());
      const make = (chance: () => number): Puff => smoke(chance, at, windAt(air, ctx.sim.world, at), o);
      return { at, plume: new Plume(puffs, { rate, life: o.life, reach, make }) };
    };
    const chimneys = [0, 1, 2].map((i) =>
      plume(
        `smoke-${i}`,
        3.5,
        { warm: 1.3, size: 6, life: 11, thick: 0.15, colour: [0.5, 0.51, 0.54] },
        1500,
      ),
    );
    const pot = plume(
      'smoke-pot',
      15,
      { warm: 1.7, size: 7.5, life: 10, thick: 0.2, colour: [0.9, 0.24, 0.05] },
      2600,
    );

    return {
      frame({ dt, world }) {
        const eye = stage.camera.position;
        for (const c of chimneys) c.plume.frame(dt, eye.distanceTo(c.at));
        // Somebody lights the pot when a delivery is on its way.
        const due = world.state(Jobs).active?.to === 'sorrel';
        pot.plume.frame(dt, due ? eye.distanceTo(pot.at) : Infinity);
      },
    };
  },
});
