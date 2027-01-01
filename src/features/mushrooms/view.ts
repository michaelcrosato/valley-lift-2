import { Object3D, Vector3 } from 'three';
import { Ground } from '#features/ground/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { fromSite } from '#world/site.ts';
import { Mushrooms, SHE, strings, type Nook } from './api.ts';

/** Metres from which nobody makes out a basket, or a string of mushrooms, any more. */
const SEEN = { basket: 260, strings: 150 } as const;
/** Her basket stands so far to the right of her, metres, and a little behind. */
const BESIDE = [0.56, 0.12] as const;
/** Two things lean on her tree: how long they are up to where they touch the bark, and how far out the foot is. */
const SHUT = { long: 0.86, foot: 0.3, side: 1.05 } as const;
const STICK = { long: 0.48, foot: 0.16, side: -1.05 } as const;
/** How a stick lies in a fist, as assets/places/freight.py has it: turned so far from the handle of a hammer, and so long. */
const FIST = { laid: Math.PI / 3, below: 0.27 } as const;

/**
 * The edge of the sheet before the stove tent, in the axes of the camp, from one pole to the other: where that is, how high
 * in the middle and how much lower at its ends. The tent is in layout.json of Larkspur, and drawn by assets/places/larkspur.py.
 */
const SHEET = { x: -10.56, z: -7, high: 2.395, lower: 0.2, half: 2.62 } as const;
/** So many strings hang side by side, and then there is a second row. */
const ROW = 5;
const ROWS = 2;
const WIDE = (2 * SHEET.half) / ROW;
/** The edge hangs through, so many metres off its middle. */
const edge = (off: number): number => SHEET.high - SHEET.lower * (off / SHEET.half) ** 2;

/** What she has with her in the woods, and what hangs in front of the stove tent when somebody has kept a secret. */
export default defineView({
  id: 'mushrooms',
  order: 65,
  async create({ stage, assets }) {
    const [solids, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/freight.glb'),
    ]);
    const one = (name: string): Object3D => {
      const { root } = solids.build(freight, { reach: { near: true, mid: true }, only: [name] });
      root.visible = false;
      return root;
    };
    const [basket, shut, stick] = [one('mushrooms'), one('parasol-shut'), one('stick')] as const;
    // In its model it lies in a hand. By itself it stands on the end that knocks.
    stick.rotation.x = FIST.laid - Math.PI / 2;
    stick.position.y = FIST.below;
    const leaning = new Object3D();
    leaning.add(stick);
    const row = Array.from({ length: ROW * ROWS }, () => one('strung'));
    stage.scene.add(basket, shut, leaning, ...row);

    const top = new Vector3();
    /** Against her tree, on one side of it. */
    const lean = (
      it: Object3D,
      { long, foot, side }: typeof SHUT | typeof STICK,
      { tree, stands }: Nook,
      floor: (x: number, z: number) => number,
    ): void => {
      const way = Math.atan2(stands.x - tree.x, tree.z - stands.z) + side;
      const [s, c] = [Math.sin(way), -Math.cos(way)];
      const out = tree.trunk + foot;
      const [x, z] = [tree.x + s * out, tree.z + c * out];
      const y = floor(x, z);
      it.position.set(x, y, z);
      top.set(-s * foot, Math.sqrt(long ** 2 - foot ** 2), -c * foot).normalize();
      it.quaternion.setFromUnitVectors(it.up, top);
    };

    let hangs = -1;
    return {
      frame({ world }) {
        const eye = stage.camera.position;
        const floor = (x: number, z: number): number => world.use(Ground).height(x, z);

        const nook = world.state(Mushrooms).out?.nook;
        const p = nook && findPerson(world, SHE);
        const here =
          nook !== undefined &&
          p?.holds === null &&
          !p.aboard &&
          Math.hypot(eye.x - nook.stands.x, eye.z - nook.stands.z) < SEEN.basket;
        basket.visible = here;
        shut.visible = here && p.shows !== true;
        stick.visible = here && p.tool !== 'stick';
        if (here) {
          const { x, z, heading } = nook.stands;
          // Her right hand is at the tree, and the basket at the other side of her.
          const at = fromSite({ x, z, heading }, -BESIDE[0], BESIDE[1]);
          basket.position.set(at.x, floor(at.x, at.z) - 0.01, at.z);
          basket.rotation.y = -heading + 0.5;
          lean(shut, SHUT, nook, floor);
          lean(leaning, STICK, nook, floor);
        }

        const camp = world.define(PLACES, 'larkspur');
        const near = Math.hypot(eye.x - camp.x, eye.z - camp.z) < SEEN.strings;
        const many = near ? Math.min(row.length, strings(world)) : 0;
        if (many === hangs) return;
        hangs = many;
        for (const [i, it] of row.entries()) {
          it.visible = i < many;
          if (!it.visible) continue;
          // From the pole that has no lantern on it toward the other one.
          const off = SHEET.half - WIDE * ((i % ROW) + 0.5);
          const second = Math.floor(i / ROW);
          const at = fromSite(camp, SHEET.x + 0.02 + 0.05 * second, SHEET.z + off);
          const [a, b] = [edge(off - WIDE / 2), edge(off + WIDE / 2)];
          it.position.set(at.x, floor(camp.x, camp.z) + (a + b) / 2 - 0.11 * second, at.z);
          it.rotation.set(0, -(camp.heading + Math.PI / 2), Math.atan2(b - a, WIDE));
          it.scale.x = WIDE;
        }
      },
    };
  },
});
