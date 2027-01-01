import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { clamp01, headingToQuat, noise1, smoothstep } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { Oil } from '#features/oil/api.ts';
import { findPerson } from '#features/people/api.ts';
import { defineView } from '#view/feature.ts';
import type { Lamp } from '#view/lamps.ts';
import { solidsFor } from '#view/solid.ts';
import { FIELD, Lamps, LIGHTER, MOTHER, STREET } from './api.ts';
import { FLAME, lameAt, lampAt, onStreet, poleAt } from './posts.ts';
import { POLE } from './round.ts';

/** Light of one of them a metre away, how far it goes, and how large one sees it. See `Lamp`. */
const LIGHT = {
  post: { bright: 6, reach: 19, glow: 0.95, lift: 0 },
  stake: { bright: 2.8, reach: 12, glow: 0.8, lift: 0.3 },
} as const;
const COLOUR = [1, 0.58, 0.235] as const;
/** Seconds: a wick has only just caught, and then it burns with all it has. */
const CATCHES = 0.5;
const BURNS = 2.6;
/** The wind from a rotor in which a flame behind glass hardly lasts, m/s, and how much of it is left there at worst. */
const BLOWS = 16;
const LEFT = 0.45;
/** Its wall is this far from the foot of the pole that leans on it, and its tip so high up, metres. */
const LEAN = { out: 0.3, top: 2.34, foot: 0.625 } as const;

const ONE = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);

/** How brightly one of them burns that has been alight for so many seconds. */
const kindled = (ago: number): number =>
  0.22 * smoothstep(0, 0.12, ago) + 0.78 * smoothstep(CATCHES, BURNS, ago);

/** The street lamps, the lanterns round the landing field, and the pole they are lit with. */
export default defineView({
  id: 'lamps',
  order: 64,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/lamplight.glb'),
      assets.model('places/freight.glb'),
    ]);
    const { world } = ctx.sim;
    const ground = world.use(Ground);
    const q = new Quaternion();
    const place = ({
      x,
      z,
      heading,
    }: {
      readonly x: number;
      readonly z: number;
      readonly heading: number;
    }): Matrix4 => {
      const h = headingToQuat(heading);
      return new Matrix4().compose(new Vector3(x, ground.height(x, z), z), q.set(h.x, h.y, h.z, h.w), ONE);
    };

    const all = Array.from({ length: STREET + FIELD }, (_, i) => place(lampAt(world, i)));
    const copies = (part: string, count: number, far: boolean): InstancedMesh => {
      const mesh = solids.many(file, part, count, { reach: { near: true, mid: true, ...(far && { far }) } });
      mesh.count = 0;
      stage.scene.add(mesh);
      return mesh;
    };
    const stands = { post: copies('post', STREET, true), stake: copies('stake', FIELD, false) };
    const dark = { post: copies('head-dark', STREET, false), stake: copies('glass-dark', FIELD, false) };
    const lit = { post: copies('head-lit', STREET, false), stake: copies('glass-lit', FIELD, false) };
    const lame = copies('post-lame', 1, false);
    lame.setMatrixAt(lame.count++, place(lameAt(world)));

    const lamps = all.map((m, i): Lamp => {
      const kind = onStreet(i) ? 'post' : 'stake';
      const { bright, reach, glow, lift } = LIGHT[kind];
      const at = new Vector3().setFromMatrixPosition(m).addScaledVector(UP, FLAME[kind]);
      const colour = new Vector3(...COLOUR).multiplyScalar(bright);
      const lamp: Lamp = { at, colour, reach, glow, lift, level: 0, flicker: 0.1 };
      stage.lamps.add(lamp);
      return lamp;
    });

    // While nobody has it, its wick is out.
    const pole = solids.build(freight, {
      reach: { near: true, mid: true },
      only: [POLE],
      uniforms: { uGlow: { value: 0 } },
    });
    for (const l of pole.lamps.values()) l.level = 0;
    const leans = poleAt(world);
    const foot = new Vector3(leans.foot.x, ground.height(leans.foot.x, leans.foot.z), leans.foot.z);
    const top = foot
      .clone()
      .add(new Vector3(Math.sin(leans.wall) * LEAN.out, LEAN.top, -Math.cos(leans.wall) * LEAN.out));
    const along = top.clone().sub(foot).normalize();
    pole.root.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), along);
    pole.root.position.copy(foot).addScaledVector(along, LEAN.foot);
    pole.root.visible = false;
    stage.scene.add(pole.root);

    const own = new Matrix4();
    const air = { x: 0, z: 0 };
    const show = (mesh: InstancedMesh, m: Matrix4, shade = 0): void => {
      own.copy(m);
      own.elements[3] = own.elements[7] = own.elements[11] = shade;
      mesh.setMatrixAt(mesh.count++, own);
    };

    return {
      frame({ world, time }) {
        const s = world.state(Lamps);
        // All of that has come with the oil.
        const { built } = world.state(Oil);
        for (const group of [stands, dark, lit]) group.post.count = group.stake.count = 0;
        for (const [i, lamp] of lamps.entries()) {
          const kind = onStreet(i) ? 'post' : 'stake';
          const m = all[i]!;
          const flame = s.lit[i];
          lamp.level = 0;
          if (kind === 'stake' && !built) continue;
          show(stands[kind], m);
          if (!flame) {
            show(dark[kind], m);
            continue;
          }
          stage.wash(air, lamp.at.x, lamp.at.y, lamp.at.z);
          const blown = clamp01(Math.hypot(air.x, air.z) / BLOWS);
          const beats = 0.5 + 0.5 * noise1(time * 9 + i * 17.3, 7);
          const burns = kindled(world.time - flame.since) * (1 - (1 - LEFT) * blown * beats);
          lamp.level = burns;
          show(lit[kind], m, burns - 1);
        }
        for (const group of [stands, dark, lit])
          for (const mesh of [group.post, group.stake]) mesh.instanceMatrix.needsUpdate = true;
        pole.root.visible = built && [LIGHTER, MOTHER].every((who) => findPerson(world, who)?.tool !== POLE);
      },
    };
  },
});
