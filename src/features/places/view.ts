import { defineView } from '#view/feature.ts';
import { PLACES } from './api.ts';

/** From further off than this the coarse map of the valley is as good. */
const REACH = 1100;

/** Keeps the ground around the nearest place painted in detail. */
export default defineView({
  id: 'places',
  order: 5,
  create({ stage, sim }) {
    const sites = [...sim.world.content(PLACES).values()].map((p) => p.site).filter((s) => s.marks);
    const cells = stage.quality.id === 'low' ? 512 : 1024;
    let first = true;
    return {
      frame() {
        const eye = stage.camera.position;
        let near = REACH;
        let site: (typeof sites)[number] | undefined;
        for (const s of sites) {
          const d = Math.hypot(s.x - eye.x, s.z - eye.z);
          if (d >= near) continue;
          near = d;
          site = s;
        }
        if (site) stage.land.tend(site, cells, first);
        first = false;
      },
      reset() {
        first = true;
      },
    };
  },
});
