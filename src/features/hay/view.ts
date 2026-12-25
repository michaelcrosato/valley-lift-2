import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { headingToQuat, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { thingOf } from '#features/countryside/api.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { shapeRange, solidsFor } from '#view/solid.ts';
import { Hay } from './api.ts';
import { SHEET, spotIn } from './meadow.ts';

/** Where the radio stands on the wagon, in its own axes: right, up, and to the back. */
const RADIO = { x: -0.3, up: 0.825, z: -1.02, turn: -1.03 } as const;
/** Metres above the ground at which the sheet lies on what is pressed flat under it. */
const LIES = 0.03;
/** Metres at which the sheet turns into its simpler shape, into its simplest, and where it is gone. */
const REACH = [38, 160, 2400] as const;

/** The sheet in the grass, with stones on its corners, and the radio that Tilda has taken out to the wagon with her. */
export default defineView({
  id: 'hay',
  order: 64,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/countryside.glb'),
      assets.model('places/freight.glb'),
    ]);
    const { world } = ctx.sim;
    const ground = world.use(Ground);

    const one = new Vector3(1, 1, 1);
    const turn = new Quaternion();
    /** One thing that never moves, in its three shapes. */
    const lying = (model: GLTF, part: string, at: Matrix4): readonly InstancedMesh[] =>
      (['near', 'mid', 'far'] as const).map((level, i) => {
        const from = i === 0 ? 0 : REACH[i - 1]!;
        const to = REACH[i]!;
        const mesh = solids.many(model, `${part}-${level}`, 1, { range: shapeRange(from, to) });
        mesh.setMatrixAt(0, at);
        mesh.visible = false;
        stage.scene.add(mesh);
        return mesh;
      });
    const spot = spotIn(world, SHEET);
    // The land is not quite level there. It lies as the grass does.
    const up = new Vector3(
      ground.height(spot.x - 1, spot.z) - ground.height(spot.x + 1, spot.z),
      2,
      ground.height(spot.x, spot.z - 1) - ground.height(spot.x, spot.z + 1),
    ).normalize();
    turn.setFromUnitVectors(new Vector3(0, 1, 0), up);
    const q = headingToQuat(spot.heading);
    turn.multiply(new Quaternion(q.x, q.y, q.z, q.w));
    const at = new Matrix4().compose(
      new Vector3(spot.x, ground.height(spot.x, spot.z) + LIES, spot.z),
      turn,
      one,
    );
    const sheet = lying(file, 'sheet', at);
    const stones = lying(file, 'sheet-stones', at);

    const radio = solids.build(freight, { reach: { near: true, mid: true }, only: ['radio'] }).root;
    const wagon = thingOf(world, 'wagon-lame');
    if (wagon) {
      const { x, z } = fromSite(wagon, RADIO.x * wagon.scale, RADIO.z * wagon.scale);
      radio.position.set(x, wagon.y + RADIO.up * wagon.scale, z);
      radio.rotation.y = RADIO.turn - wagon.heading;
    }
    radio.visible = false;
    stage.scene.add(radio);

    const flat = { x: spot.x, z: spot.z, heading: spot.heading, wide: SHEET.wide, long: SHEET.long };
    const show = (world: World): void => {
      const s = world.state(Hay);
      const out = s.stage === 'waits' || s.stage === 'works' || s.stage === 'over';
      // It does not get up again at once when somebody picks up the sheet.
      stage.land.press('hay.sheet', out ? flat : undefined);
      for (const m of sheet) m.visible = out && s.sheet === 'grass';
      for (const m of stones) m.visible = out;
      radio.visible = out && wagon !== undefined;
    };
    return {
      frame({ world }) {
        show(world);
      },
    };
  },
});
