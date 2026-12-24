import { vec3 } from '#kernel/index.ts';
import { hoursAt, rushing } from '#features/clock/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import type { Damp } from '#view/wet.ts';
import { rainOf } from '#world/weather.ts';
import { lately, rainsAt, wetBy, type Falling } from './api.ts';
import { Drops } from './view/drops.ts';

export default defineView({
  id: 'showers',
  create(ctx) {
    const { stage } = ctx;
    const drops = new Drops(stage);
    const wind = vec3();
    let rains: Falling[] = [];
    // All of the land at once after loading. Later a few rows of it in every picture.
    let fresh = true;
    const hard = (x: number, z: number): number => rains.reduce((m, r) => Math.max(m, rainOf(r, x, z)), 0);
    // The drops fall around the camera, wherever that has got to in the end.
    stage.before.add((dt) => {
      const eye = stage.camera.position;
      const here = hard(eye.x, eye.z);
      if (here > 0) windAt(wind, ctx.sim.world, eye);
      drops.frame(dt, wind, here);
    });
    return {
      reset() {
        fresh = true;
      },
      frame({ world }) {
        const hours = hoursAt(world);
        rains = rainsAt(world, hours);
        stage.veil.rains(rains);
        const fallen = lately(world, hours);
        const at = (out: Damp, x: number, z: number): void => {
          out.wet = wetBy(fallen, x, z);
          out.rain = hard(x, z);
        };
        stage.wet.work(fallen.length > 0 ? at : undefined, fresh || rushing(world));
        fresh = false;
      },
    };
  },
});
