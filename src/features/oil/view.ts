import { Quaternion, Vector3, type Object3D } from 'three';
import { headingToQuat } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { between as hours } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { berth, DRUMS, Oil, rackAt } from './api.ts';
import { drumAt, lying } from './roll.ts';
import { CLOTH, HALF, RAIL_TOP, squareAt, STANDS, WEDGED } from './town.ts';

/** Metres from which nobody can tell a drum from a stone. */
const SEEN = 900;
/** Two lanterns stand at its corners as long as it lies there after sunset, and so far from it, metres. */
const DUSK = hours(17.3, 6.2);
/** Metres above the cobbles. */
const LIES = 0.006;
const BESIDE = 0.28;

const at = new Vector3();
const turned = new Quaternion();
const put = (o: Object3D, p: Readonly<{ x: number; y: number; z: number }>, heading: number): void => {
  const q = headingToQuat(heading);
  o.position.copy(at.set(p.x, p.y, p.z));
  o.quaternion.copy(turned.set(q.x, q.y, q.z, q.w));
};

/** Hedda's tablecloth on the square, the drums on their way over the cobbles, and the rack they lie in. */
export default defineView({
  id: 'oil',
  order: 64,
  async create({ stage, assets }) {
    const [solids, file, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/oil.glb'),
      assets.model('places/freight.glb'),
    ]);
    const one = (...only: string[]): Object3D => {
      const { root } = solids.build(file, { reach: { near: true, mid: true }, only });
      root.visible = false;
      stage.scene.add(root);
      return root;
    };
    const cloth = one('cloth', 'irons');
    const rack = one('rack');
    const [tap, wedge] = [one('tap'), one('wedge')];
    const drums = Array.from({ length: DRUMS }, (_, i) => one(`drum-${i}`));
    const lanterns = [-1, 1].map(() => {
      const { root } = solids.build(freight, { reach: { near: true }, only: ['lantern'] });
      root.visible = false;
      stage.scene.add(root);
      return root;
    });

    return {
      frame({ world }) {
        const s = world.state(Oil);
        const ground = world.use(Ground);
        const eye = stage.camera.position;
        const square = squareAt(world);
        const near = Math.hypot(eye.x - square.x, eye.z - square.z) < SEEN;
        const on = (p: { readonly x: number; readonly z: number }, up = 0): Vector3 =>
          new Vector3(p.x, ground.height(p.x, p.z) + up, p.z);

        cloth.visible = near && s.cloth;
        if (cloth.visible) {
          // No stone sticks out through it.
          const spot = on(square, LIES);
          for (const x of [-1, 0, 1])
            for (const z of [-1, 0, 1])
              spot.y = Math.max(
                spot.y,
                on(fromSite(square, (x * CLOTH.wide) / 2, (z * CLOTH.long) / 2), LIES).y,
              );
          put(cloth, spot, square.heading);
        }
        const lit = cloth.visible && DUSK(world);
        for (const [i, o] of lanterns.entries()) {
          o.visible = lit;
          const side = i === 0 ? -1 : 1;
          if (lit)
            put(
              o,
              on(fromSite(square, side * (CLOTH.wide / 2 + BESIDE), -side * (CLOTH.long / 2 + BESIDE))),
              square.heading + i,
            );
        }

        const place = rackAt(world);
        rack.visible = near && s.built;
        if (rack.visible) put(rack, on(place), place.heading);
        for (const o of [...drums, tap, wedge]) o.visible = false;
        if (!near) return;
        for (const r of s.rolls) {
          const o = drums[r.drum]!;
          const { p, q } = drumAt(world, r);
          o.visible = true;
          o.position.set(p.x, p.y, p.z);
          o.quaternion.set(q.x, q.y, q.z, q.w);
        }
        for (const [i, { drum, turned: turn }] of s.rack.entries()) {
          const o = drums[drum]!;
          const q = lying(place.heading + Math.PI, turn);
          o.visible = true;
          o.position.copy(on(berth(world, i), STANDS));
          o.quaternion.set(q.x, q.y, q.z, q.w);
        }
        // The one nearest to the ramp has the tap in it, and something behind it that keeps it there.
        const last = s.rack.length - 1;
        if (last < 0 || s.rolls.length > 0) return;
        tap.visible = wedge.visible = true;
        put(tap, on(berth(world, last, HALF), STANDS), place.heading);
        put(wedge, on(berth(world, last, 0, -WEDGED), RAIL_TOP), place.heading + Math.PI);
      },
    };
  },
});
