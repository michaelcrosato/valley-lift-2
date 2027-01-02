import type { Object3D } from 'three';
import { Ground } from '#features/ground/api.ts';
import { POLES } from '#features/people/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { Rig, STUCK, TOOL } from './api.ts';

/** Nobody sees a tent pole from further away than this, metres. Its rag is another matter. */
const SEEN = 420;

/** The poles that stand in the ground. In somebody's hands they belong to the people. */
export default defineView({
  id: 'rig',
  order: 64,
  async create({ stage, assets }) {
    const [solids, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/freight.glb'),
    ]);
    const shown = new Map<string, Object3D>();
    return {
      reset() {
        for (const o of shown.values()) stage.drop(o);
        shown.clear();
      },
      frame({ world }) {
        const poles = world.state(Rig).poles ?? {};
        for (const [name, o] of shown)
          if (!poles[name]) {
            stage.drop(o);
            shown.delete(name);
          }
        const eye = stage.camera.position;
        for (const [name, { x, z, has }] of Object.entries(poles)) {
          const near = has === null && Math.hypot(eye.x - x, eye.z - z) < SEEN;
          let o = shown.get(name);
          if (!o) {
            if (!near) continue;
            o = solids.build(freight, { reach: { near: true, mid: true }, only: [TOOL] }).root;
            o.rotation.x = Math.PI / 2;
            stage.scene.add(o);
            shown.set(name, o);
          }
          o.visible = near;
          o.position.set(x, world.use(Ground).height(x, z) + STUCK - POLES[TOOL]!, z);
        }
      },
    };
  },
});
