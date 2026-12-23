import { Vector3 } from 'three';
import { defineView } from '#view/feature.ts';
import { Weather } from './api.ts';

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
    return {
      frame({ world }) {
        const { sun, toward, wind } = world.state(Weather);
        light(sun);
        stage.setWind(Math.sin(toward) * wind, -Math.cos(toward) * wind);
      },
    };
  },
});
