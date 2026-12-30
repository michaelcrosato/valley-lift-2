import { Vector3 } from 'three';
import { vec3 } from '#kernel/index.ts';
import { hoursAt, rushing } from '#features/clock/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import { ROOFS, type Awning, type Damp } from '#view/wet.ts';
import { rainOf } from '#world/weather.ts';
import { lately, rainsAt, shelters, wetBy, type Fallen, type Falling } from './api.ts';
import { Drops } from './view/drops.ts';
import { Steam } from './view/steam.ts';

export default defineView({
  id: 'showers',
  create(ctx) {
    const { stage } = ctx;
    const drops = new Drops(stage);
    const steam = new Steam(puffsFor(stage));
    const wind = vec3();
    const was = new Vector3();
    let rains: Falling[] = [];
    let fallen: Fallen[] = [];
    // All of the land at once after loading. Later a few rows of it in every picture.
    let fresh = true;
    const hard = (x: number, z: number): number => rains.reduce((m, r) => Math.max(m, rainOf(r, x, z)), 0);
    // The drops fall around the camera, wherever that has got to in the end.
    stage.before.add((dt) => {
      const eye = stage.camera.position;
      const here = hard(eye.x, eye.z);
      if (here > 0) windAt(wind, ctx.sim.world, eye);
      drops.frame(dt, wind, here);
      stage.lens.frame(dt, here, dt > 0 ? Math.min(90, was.distanceTo(eye) / dt) : 0);
      was.copy(eye);
      const { world } = ctx.sim;
      if (dt > 0 && fallen.length > 0 && !rushing(world))
        steam.frame(dt, world, eye, (x, z) => wetBy(fallen, x, z), hard);
    });
    // Those near the camera keep the rain off what is under them.
    const roofs = shelters(ctx.sim.world);
    const near = (a: Awning): number =>
      Math.hypot(a.x - stage.camera.position.x, a.z - stage.camera.position.z);
    return {
      reset() {
        fresh = true;
      },
      frame({ world }) {
        const hours = hoursAt(world);
        rains = rainsAt(world, hours);
        stage.veil.rains(rains);
        fallen = lately(world, hours);
        const at = (out: Damp, x: number, z: number): void => {
          out.wet = wetBy(fallen, x, z);
          out.rain = hard(x, z);
        };
        stage.wet.work(fallen.length > 0 ? at : undefined, fresh || rushing(world));
        stage.wet.roofs(
          roofs
            .filter((a) => near(a) < 110)
            .sort((a, b) => near(a) - near(b))
            .slice(0, ROOFS),
        );
        fresh = false;
      },
    };
  },
});
