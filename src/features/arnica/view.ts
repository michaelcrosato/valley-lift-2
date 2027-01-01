import { vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { hourOf, isDark, lightsOn } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { passing } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Doors } from '#view/doors.ts';
import { defineView } from '#view/feature.ts';
import { Plume, puffsFor, smoke } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { ARNICA, open } from './api.ts';
import { spots } from './layout.ts';

/** What comes out of a chimney under which cheese is made: one finds the hut by it. */
const SMOKE = { warm: 1.4, size: 6.5, life: 11, thick: 0.17, colour: [0.55, 0.56, 0.58] } as const;

export default defineView({
  id: 'arnica',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/arnica.glb')]);
    const place = world.define(PLACES, ARNICA);
    const awake = { value: 0 };
    const built = solids.build(file, { reach: { near: true, mid: true, far: true }, awake });
    const { root, part } = built;
    root.position.copy(siteSpot(place, world.use(Ground).height(place.x, place.z)));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);
    root.updateMatrixWorld();
    const doors = new Doors(stage, place, spots, built);

    const top = root.localToWorld(part('smoke').position.clone());
    const air = vec3();
    const plume = new Plume(puffsFor(stage), {
      ...{ rate: 4, life: SMOKE.life, reach: 2400 },
      make: (chance) => smoke(chance, top, windAt(air, ctx.sim.world, top), SMOKE),
    });

    return {
      frame({ dt, world }) {
        const lives = open(world);
        if (lives) plume.frame(dt, stage.camera.position.distanceTo(top));
        awake.value = lives ? lightsOn(hourOf(world)) : 0;
        doors.frame(dt, isDark(world), (spot) => passing(world, place, place.spots![spot]!));
      },
    };
  },
});
