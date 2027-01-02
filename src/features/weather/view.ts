import { damp, vec3 } from '#kernel/index.ts';
import { hourOf } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { flowAt, mistAt, Weather } from './api.ts';

/** Metres above the ground where the wind that moves the grass and the trees is read. */
const TREETOPS = 10;

/** Sets the wind and the mist. Before the other views, because they move in one and are seen through the other. */
export default defineView({
  id: 'weather',
  order: 0,
  create({ stage }) {
    const open = { x: 0, z: 0 };
    const here = { x: 0, z: 0 };
    const at = vec3();
    let fresh = true;
    const mist = stage.uniforms.uMist!;
    const haze = stage.uniforms.uDamp!;
    return {
      reset() {
        fresh = true;
      },
      frame({ world, dt }) {
        const s = world.state(Weather);
        open.x = Math.sin(s.high.toward) * s.high.wind;
        open.z = -Math.cos(s.high.toward) * s.high.wind;
        // What leans and waves near you does so in the wind you are in, not in that of the whole valley.
        const ground = world.use(Ground);
        const { x, z } = stage.focus;
        const f = flowAt(s, ground, Object.assign(at, { x, y: ground.top(x, z) + TREETOPS, z }));
        const soon = fresh ? 1e3 : 1.1;
        here.x = damp(here.x, f.x * f.gain * s.wind, soon, Math.max(dt, fresh ? 1 : 0));
        here.z = damp(here.z, f.z * f.gain * s.wind, soon, Math.max(dt, fresh ? 1 : 0));
        fresh = false;
        stage.setWind(open, here);
        // Banks along the river, and a thin haze everywhere else that never quite goes.
        const m = mistAt(hourOf(world));
        mist.value = 0.0022 * m;
        haze.value = 0.0000225 + 0.000055 * m;
      },
    };
  },
});
