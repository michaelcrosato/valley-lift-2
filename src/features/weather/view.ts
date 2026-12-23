import { Vector3 } from 'three';
import { defineView } from '#view/feature.ts';
import { Weather } from './api.ts';

/** Lights the valley by where the sun stands. First of all the views, because the others are lit by it. */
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
    return { frame: ({ world }) => light(world.state(Weather).sun) };
  },
});
