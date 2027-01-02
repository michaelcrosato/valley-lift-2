import { Quaternion, type Object3D } from 'three';
import { headingToQuat, quat, rotate3, smoothstep, vec3, wrapAngle, type Vec3 } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { Afloat } from '#features/hook/api.ts';
import { Person } from '#features/people/api.ts';
import { between } from '#features/physics/api.ts';
import { defineView } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { BANKS, Ferry, HULL, type Bank } from './api.ts';
import { boatOf } from './boat.ts';
import { Bilge } from './view/bilge.ts';
import { Lines } from './view/lines.ts';
import { ACROSS, far, postAt } from './water.ts';

/** Metres from which nobody can make out a post, or a rope. */
const SEEN = { posts: 900, ropes: 700, water: 260, drops: 220 } as const;

/** Where a bucketful leaves the bucket, in her own axes, and how fast. */
const THROWN = { at: vec3(1.25, 1.12, 1.05), fast: 2.7, up: 0.9, drops: 16 } as const;
/** So long after that it is in the river, seconds, and so far out from her. */
const FALLS = { after: 0.52, out: 2.55 } as const;
/** From so fast through the water she throws it up in front, m/s, and so many sheets of it a second for each m/s more. */
const BOW = { from: 2.6, sheets: 7, most: 26 } as const;

/** The posts, the ropes, and the water in her. She herself is a load like any other, in places/slung.glb. */
export default defineView({
  id: 'ferry',
  order: 65,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/ferry.glb')]);
    const at = (bank: Bank, part: string): Object3D => {
      const { root } = solids.build(file, { reach: { near: true, mid: true }, only: [part] });
      const { x, z } = postAt(bank);
      const ground = ctx.sim.world.use(Ground);
      // The cleat looks at the river.
      const q = headingToQuat(bank === 'teasel' ? wrapAngle(ACROSS + Math.PI) : ACROSS);
      root.position.set(x, ground.height(x, z), z);
      root.quaternion.copy(new Quaternion(q.x, q.y, q.z, q.w));
      stage.scene.add(root);
      return root;
    };
    const posts = BANKS.map((bank) => ({ bank, post: at(bank, 'post'), turns: at(bank, 'turns') }));
    const lines = new Lines(stage);
    const bilge = new Bilge(stage);
    const puffs = puffsFor(stage);
    const chance = (): number => puffs.chance();

    const p = vec3();
    const q = quat();
    /** Water on its way from a bucket into the river, and sheets that are owed to the bow. */
    const falling: { left: number; readonly at: Vec3 }[] = [];
    let owed = 0;
    let splash = 0;

    /** From her own axes to the world. */
    const onHer = (spot: Vec3): Vec3 => {
      const o = rotate3(vec3(), q, spot);
      return vec3(p.x + o.x, p.y + o.y, p.z + o.z);
    };
    const sheet = (spot: Vec3, v: Vec3, high: number, solid: number): void => {
      const white = 0.88 + 0.16 * chance();
      puffs.add({
        ...{ x: spot.x, y: spot.y, z: spot.z, vx: v.x, vy: 0, vz: v.z, wx: 0, wy: 0, wz: 0, drag: 1 },
        ...{ size: 0.1, grow: high, life: 1.05 * Math.sqrt(high) },
        ...{ r: white * 0.94, g: white * 0.98, b: white, thick: solid * (0.7 + 0.3 * chance()), speck: 5 },
      });
    };

    return {
      reset() {
        lines.reset();
        bilge.hide();
        falling.length = 0;
        owed = splash = 0;
      },
      event(e) {
        if (e.type === 'telegraph:cut') lines.cut(e.data.id, e.data);
        if (e.type !== 'ferry:bailed') return;
        const b = boatOf(ctx.sim.world)?.body;
        if (!b || far(b.p, stage.camera.position) > SEEN.drops) return;
        splash = 1;
        between(b, 1, p, q);
        const from = onHer(THROWN.at);
        const out = rotate3(vec3(), q, vec3(1, 0, 0));
        for (let i = 0; i < THROWN.drops; i++) {
          const fast = THROWN.fast * (0.72 + 0.5 * chance());
          const [x, z] = [out.x * fast + (chance() - 0.5) * 0.7, out.z * fast + (chance() - 0.5) * 0.7];
          const size = 0.05 + 0.11 * chance() ** 2;
          puffs.add({
            ...{ x: from.x, y: from.y + 0.16 * (chance() - 0.5), z: from.z },
            ...{ vx: b.v.x + x, vy: THROWN.up * (0.5 + chance()), vz: b.v.z + z },
            ...{ wx: 0, wy: 0, wz: 0, drag: 0.15, size, grow: size * 1.3, life: 0.66 + 0.1 * chance() },
            ...{ r: 0.66, g: 0.7, b: 0.68, thick: 0.72, speck: 1, rise: -14 },
          });
        }
        falling.push({ left: FALLS.after, at: onHer(vec3(THROWN.at.x + FALLS.out, 0, THROWN.at.z)) });
      },
      frame({ dt, alpha, world }) {
        const s = world.state(Ferry);
        const eye = stage.camera.position;
        for (const { bank, post, turns } of posts) {
          post.visible = far(post.position, eye) < SEEN.posts;
          turns.visible = post.visible && s.ends[bank] !== null;
        }
        const b = boatOf(world);
        const near = b
          ? Math.min(far(b.body.p, eye), ...posts.map((o) => far(o.post.position, eye)))
          : Infinity;
        lines.frame(dt, alpha, world, near < SEEN.ropes);

        splash = Math.max(0, splash - dt / 1.4);
        const wet = b && world.get(b.entity, Afloat);
        if (!b || !wet || far(b.body.p, eye) > SEEN.water) {
          bilge.hide();
          falling.length = 0;
          return;
        }
        between(b.body, alpha, p, q);
        let wades = 0;
        for (const [, who] of world.query(Person))
          if (who.deck?.on === b.entity && who.works?.does === 'bail') wades = 0.25;
        bilge.frame(dt, wet.aboard, b.body, p, q, Math.max(splash * 0.6, wades));

        const ground = world.use(Ground);
        for (let i = falling.length - 1; i >= 0; i--) {
          const f = falling[i]!;
          f.left -= dt;
          if (f.left > 0) continue;
          falling.splice(i, 1);
          const level = ground.water(f.at.x, f.at.z);
          if (level === undefined) continue;
          for (let k = 0; k < 4; k++)
            sheet(
              vec3(f.at.x + (chance() - 0.5) * 0.9, level, f.at.z + (chance() - 0.5) * 0.9),
              vec3(),
              0.2 + 0.25 * chance(),
              0.55,
            );
        }

        // What she pushes in front of her.
        const over = Math.max(0, wet.ahead - BOW.from);
        owed = wet.deep > 0 && over > 0 ? owed + Math.min(BOW.most, BOW.sheets * over) * dt : 0;
        for (; owed >= 1; owed--) {
          const side = 2 * chance() - 1;
          const spot = onHer(vec3(side * (HULL.wide / 2 + 0.1), 0, -HULL.flat - 0.75 * chance()));
          const level = ground.water(spot.x, spot.z);
          if (level === undefined) continue;
          spot.y = level - 0.04;
          const v = rotate3(vec3(), q, vec3(side * (0.6 + 0.3 * over), 0, 0));
          sheet(
            spot,
            vec3(b.body.v.x * 0.4 + v.x, 0, b.body.v.z * 0.4 + v.z),
            (0.25 + 0.5 * chance()) * (0.6 + 0.5 * smoothstep(0, 4, over)),
            0.35 + 0.4 * smoothstep(0, 3, over),
          );
        }
      },
    };
  },
});
