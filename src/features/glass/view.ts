import { Matrix4, Quaternion, Vector3 } from 'three';
import { headingToQuat } from '#kernel/index.ts';
import { BRITTLE } from '#features/cargo/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Copies } from '#view/copies.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { CRATES, GLASS, HOLDS, LOADS, stacked } from './api.ts';
import { stack } from './stack.ts';

/** Nobody sees it from further off, metres. */
const SEEN = 480;
const ONE = new Vector3(1, 1, 1);

/** The crates that wait at the camp, on what was to become a tower. What is on its way is drawn with all other freight. */
export default defineView({
  id: 'glass',
  order: 63,
  async create(ctx) {
    const { stage, assets, sim } = ctx;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/freight.glb')]);
    const reach = { near: true, mid: true };
    const most = LOADS.length * CRATES;
    const { pieces } = sim.world.define(BRITTLE, GLASS);
    const crates = new Copies(stage, solids, file, GLASS, most, reach);
    const panes = new Copies(stage, solids, file, pieces!.whole, most * HOLDS, reach);
    const stands = pieces!.at.map(({ x, y, z, turn }) =>
      new Matrix4().makeRotationY(turn).setPosition(x, y, z),
    );
    const home = sim.world.define(PLACES, HOME);
    let shown: number | undefined;
    return {
      frame({ world }) {
        const eye = stage.camera.position;
        const count = Math.hypot(eye.x - home.x, eye.z - home.z) < SEEN ? stacked(world) : 0;
        if (count === shown) return;
        shown = count;
        for (const c of [crates, panes]) c.begin();
        if (count > 0)
          for (const { x, y, z, heading } of stack(world)) {
            const q = headingToQuat(heading);
            const at = new Matrix4().compose(new Vector3(x, y, z), new Quaternion(q.x, q.y, q.z, q.w), ONE);
            crates.add(at);
            for (const s of stands) panes.add(at.clone().multiply(s));
          }
        for (const c of [crates, panes]) c.end();
      },
    };
  },
});
