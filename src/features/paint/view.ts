import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { quat, vec3 } from '#kernel/index.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { between, Body } from '#features/physics/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { Stains } from './api.ts';
import { colourOf } from './dyes.ts';
import { MANY } from './floor.ts';

/** Metres from which nobody sees anything on a floor through a door. */
const SEEN = 60;
/** How thick a puddle is, and how much higher the next one lies, so that one covers the other. */
const THICK = 0.003;
const NEXT = 0.0009;
/** What has soaked in is darker than what is still in the tub. */
const DRIED = 0.86;

/** What went over the rim of a tub, on the floor of a cabin. It is there for good. */
export default defineView({
  id: 'paint',
  order: 65,
  async create({ stage, assets }) {
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/freight.glb')]);
    const mesh = solids.many(file, 'splat', MANY, { reach: { near: true } });
    mesh.count = 0;
    stage.scene.add(mesh);

    const p = vec3();
    const q = quat();
    const [body, own] = [new Matrix4(), new Matrix4()];
    const [at, turn, size, lies] = [new Vector3(), new Quaternion(), new Vector3(1, 1, 1), new Euler()];
    const tint = new Color();
    const rgb = [0, 0, 0];

    return {
      frame({ world, alpha }) {
        mesh.count = 0;
        const eye = stage.camera.position;
        for (const [craft, { list }] of world.query(Stains)) {
          const b = world.need(craft, Body);
          between(b, alpha, p, q);
          if (Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z) > SEEN) continue;
          const floor = world.define(AIRFRAMES, world.need(craft, Craft).airframe).cabin?.slots[0]?.y ?? 0;
          body.compose(at.copy(p), turn.copy(q), size.set(1, 1, 1));
          list.forEach((s, i) => {
            if (mesh.count >= MANY) return;
            at.set(s.x, floor + 0.002 + i * NEXT, s.z);
            own.compose(at, turn.setFromEuler(lies.set(0, s.turn, 0)), size.set(s.r, THICK, s.r));
            own.premultiply(body);
            tint.set(colourOf(s.paint)).multiplyScalar(DRIED).toArray(rgb);
            rgb.forEach((c, k) => (own.elements[k * 4 + 3] = c - 1));
            mesh.setMatrixAt(mesh.count++, own);
          });
        }
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  },
});
