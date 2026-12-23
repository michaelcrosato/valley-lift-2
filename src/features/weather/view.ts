import { Vector3 } from 'three';
import { damp, vec3 } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { flowAt, Weather } from './api.ts';

/** Metres above the ground where the wind that moves the grass and the trees is read. */
const TREETOPS = 10;

/** Sets the sun and the wind. First of all the views, because the others are lit by one and moved by the other. */
export default defineView({
  id: 'weather',
  order: 0,
  create({ stage, sim }) {
    const lit = { heading: NaN, elevation: NaN };
    const light = ({ heading, elevation }: typeof lit): void => {
      if (heading === lit.heading && elevation === lit.elevation) return;
      lit.heading = heading;
      lit.elevation = elevation;
      const flat = Math.cos(elevation);
      stage.setSun(new Vector3(Math.sin(heading) * flat, Math.sin(elevation), -Math.cos(heading) * flat));
    };
    light(sim.world.state(Weather).sun);
    const open = { x: 0, z: 0 };
    const here = { x: 0, z: 0 };
    const at = vec3();
    let fresh = true;
    return {
      reset() {
        fresh = true;
      },
      frame({ world, dt }) {
        const s = world.state(Weather);
        light(s.sun);
        open.x = Math.sin(s.toward) * s.wind;
        open.z = -Math.cos(s.toward) * s.wind;
        // What leans and waves near you does so in the wind you are in, not in that of the whole valley.
        const ground = world.use(Ground);
        const { x, z } = stage.focus;
        const f = flowAt(s, ground, Object.assign(at, { x, y: ground.top(x, z) + TREETOPS, z }));
        const soon = fresh ? 1e3 : 1.1;
        here.x = damp(here.x, f.x * f.gain * s.wind, soon, Math.max(dt, fresh ? 1 : 0));
        here.z = damp(here.z, f.z * f.gain * s.wind, soon, Math.max(dt, fresh ? 1 : 0));
        fresh = false;
        stage.setWind(open, here);
      },
    };
  },
});
