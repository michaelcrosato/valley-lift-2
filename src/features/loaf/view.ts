import { Quaternion, Vector3 } from 'three';
import { DEG, quat, rotate3, vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { between, Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { eatenFor, Loaf } from './api.ts';
import { BOARD, TABLE } from './steps.ts';

/** The empty seat beside the pilot, in the axes of the craft, and how the loaf lies on it. */
const SEAT = vec3(-0.5, -0.494, -2.21);
const LIES = 34 * DEG;
/** After so many hours some of it is gone, once nobody looks, or after so many more even if somebody does. */
const CUT = { from: 0.12, by: 1.2, seen: 30 };
/** Nobody sees a loaf from further away than this, metres. */
const SEEN = 160;

const UP = new Vector3(0, 1, 0);
const at = vec3();
const lean = quat();
const turned = new Quaternion().setFromAxisAngle(UP, -LIES);

/** The loaf where nobody has it in their arms: on the seat beside you, and on Dagny's table. */
export default defineView({
  id: 'loaf',
  order: 62,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/freight.glb'),
    ]);
    const [whole, cut] = ['loaf', 'loaf-cut'].map((name) => {
      const { root } = solids.build(freight, { reach: { near: true }, only: [name] });
      root.visible = false;
      stage.scene.add(root);
      return root;
    });
    const camp = ctx.sim.world.define(PLACES, HOME);
    const { x, z, turn } = camp.spots![TABLE]!;
    const ahead = turn * DEG;
    const onTable = siteSpot(
      camp,
      ctx.sim.world.use(Ground).height(camp.x, camp.z) + BOARD.up,
      x + Math.sin(ahead) * BOARD.ahead,
      z - Math.cos(ahead) * BOARD.ahead,
    );
    const facing = new Quaternion()
      .copy(siteQuat(camp))
      .multiply(new Quaternion().setFromAxisAngle(UP, -ahead - 0.5));
    let begun = false;

    return {
      frame({ alpha, world }) {
        const s = world.state(Loaf);
        const body = s.at === 'aboard' && s.craft !== null ? world.get(s.craft, Body) : undefined;
        const eye = stage.camera.position;
        if (body) {
          between(body, alpha, at, lean);
          whole!.quaternion.copy(lean).multiply(turned);
          const seat = rotate3(vec3(), lean, SEAT);
          whole!.position.set(at.x + seat.x, at.y + seat.y, at.z + seat.z);
        }
        const table = s.at === 'table';
        if (table) {
          const far = Math.hypot(eye.x - onTable.x, eye.z - onTable.z);
          const gone = eatenFor(world);
          begun ||= gone > (far > CUT.seen ? CUT.from : CUT.by);
          for (const o of [whole!, cut!]) {
            o.position.copy(onTable);
            o.quaternion.copy(facing);
          }
        } else begun = false;
        const near = (table || body) && eye.distanceTo(whole!.position) < SEEN;
        whole!.visible = near === true && !begun;
        cut!.visible = near === true && begun;
      },
      reset() {
        begun = false;
      },
    };
  },
});
