import { Group, Quaternion, Vector3, type Object3D } from 'three';
import { clamp01, lerp, smoothstep, TICK, vec3, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson } from '#features/people/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { ROUND_TABLE, Table, type TableData } from './api.ts';
import { CRATE, crateAt, cratesOf, LONG, spotIn, TINS, tinsUnder } from './camp.ts';
import { HIGH, newPose, poseOf, RIM, type Bearer } from './pose.ts';

/** Metres from which nobody makes out a table any more. */
const SEEN = 420;
/** The leg that came off: how long it is, how thick, how fast it turns over, radians a second, and what a meadow gives back. */
const LEG = { long: HIGH - 0.034, half: 0.028, turns: vec3(5.2, 0.7, 3.1), bounce: 0.22 } as const;
const G = 9.81;
/** How crooked the two crates always stood, radians. */
const CROOKED = 0.052;

const UP = new Vector3(0, 1, 0);
const ALONG = new Vector3(1, 0, 0);
const turned = new Quaternion();
const spin = new Quaternion();
const axis = new Vector3();

/** The table wherever it does not hang on a line, the leg that it lost, and what Dagny makes of her two crates. */
export default defineView({
  id: 'table',
  order: 64,
  async create({ stage, assets }) {
    const [solids, slung, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/slung.glb'),
      assets.model('places/freight.glb'),
    ]);
    const near = { reach: { near: true, mid: true } } as const;

    const table = solids.build(slung, { ...near, only: [ROUND_TABLE] });
    const own = table.part(`${ROUND_TABLE}-leg`);
    const tins = Array.from({ length: TINS }, (_, i) => table.part(`${ROUND_TABLE}-tin-${i + 1}`));
    table.part(`${ROUND_TABLE}-taut`).visible = table.part(`${ROUND_TABLE}-loose`).visible = false;

    // A leg by itself. In its model it hangs under a table that nobody sees.
    const leg = solids.build(slung, { ...near, only: [ROUND_TABLE] }).part(`${ROUND_TABLE}-leg`);
    leg.removeFromParent();
    leg.position.set(0, LEG.long / 2, 0);
    const lost = new Group();
    lost.add(leg);

    const camp = new Group();
    const one = (name: string): Object3D => {
      const o = solids.build(freight, { ...near, only: [name] }).root;
      camp.add(o);
      return o;
    };
    const crates = [one('seat-1'), one('seat-2')] as const;
    const blanket = one('seat-blanket');
    const supper = one('seat-supper');
    stage.scene.add(table.root, lost, camp);

    const pose = newPose();
    const floor = (world: World, x: number, z: number): number => world.use(Ground).height(x, z);
    const far = (x: number, z: number): number =>
      Math.hypot(stage.camera.position.x - x, stage.camera.position.z - z);

    /** Whoever has it in their hands, as the picture shows them, and how far it has turned by then. */
    const bearer = (world: World, s: TableData, alpha: number): readonly [Bearer | undefined, number] => {
      const p = s.by === null ? undefined : findPerson(world, s.by);
      if (!p) return [undefined, s.rolled];
      const { heading } = p;
      const [x, z] = [lerp(p.x0, p.x, alpha), lerp(p.z0, p.z, alpha)];
      const under = fromSite({ x, z, heading }, 1.2, 0);
      const back = [p.x - x, p.z - z] as const;
      const gone = back[0] * Math.sin(heading) - back[1] * Math.cos(heading);
      return [
        { x, y: floor(world, under.x, under.z), z, heading },
        s.at === 'rolls' ? s.rolled - gone / RIM : s.rolled,
      ];
    };

    /** It turns over as it falls, hops once, and lies in the grass from then on. */
    const falls = ({ time, p, q, v }: NonNullable<TableData['fell']>, world: World, now: number): void => {
      // The air takes half of what it had within three seconds.
      const goes = (t: number): number => (1 - Math.exp(-0.25 * t)) / 0.25;
      const t = Math.max(0, now - time);
      let [x, z] = [p.x + v.x * goes(t), p.z + v.z * goes(t)];
      let y = p.y + v.y * t - (G / 2) * t * t;
      const ground = floor(world, x, z) + LEG.half;
      let [over, flat] = [t, 0];
      if (y < ground) {
        // When it got there, how fast it was, and how long it was in the air once more.
        const hit = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * G * (p.y - ground)))) / G;
        const since = Math.max(0, t - hit);
        const fast = Math.max(0, G * hit - v.y) * LEG.bounce;
        const hop = (2 * fast) / G;
        const on = 0.3 * Math.min(since, hop);
        [x, z] = [p.x + v.x * (goes(hit) + on), p.z + v.z * (goes(hit) + on)];
        y = floor(world, x, z) + LEG.half + Math.max(0, fast * since - (G / 2) * since * since);
        [over, flat] = [hit + on, clamp01(since / Math.max(0.05, hop))];
      }
      lost.position.set(x, y, z);
      const { x: a, y: b, z: c } = LEG.turns;
      spin.setFromAxisAngle(axis.set(a, b, c).normalize(), over * Math.hypot(a, b, c));
      lost.quaternion.set(q.x, q.y, q.z, q.w).multiply(spin);
      // On its side in the end, more or less the way it went.
      turned.setFromAxisAngle(UP, Math.atan2(v.x, v.z) + 0.6);
      lost.quaternion.slerp(turned.multiply(spin.setFromAxisAngle(ALONG, Math.PI / 2)), flat);
    };

    /** Two crates, on end or on their sides or on the way there, in the axes of the spot where they always stood. */
    const seats = (world: World, s: TableData): void => {
      const spot = spotIn(world);
      const all = cratesOf(world);
      camp.visible = all !== 'laid' && far(spot.x, spot.z) < SEEN;
      if (!camp.visible) return;
      const level = floor(world, spot.x, spot.z);
      camp.position.set(spot.x, level, spot.z);
      camp.rotation.y = -spot.heading;
      for (const which of [0, 1] as const) {
        const side = which === 0 ? -1 : 1;
        const { x, z, turn } = crateAt(which, s.moved);
        const at = fromSite(spot, x, z);
        // Over its lower edge, slowly first and then by itself.
        const over = (Math.PI / 2) * turn ** 2.2;
        const crate = crates[which];
        crate.position.set(
          x,
          floor(world, at.x, at.z) - level + (CRATE.deep / 2) * Math.sin(over),
          z - side * (CRATE.high / 2 + (CRATE.deep / 2) * Math.cos(over)),
        );
        crate.rotation.set(side * over, side * CROOKED * (1 - clamp01(s.moved - which)), 0);
      }
      // She throws it over them, and it comes down.
      const { does, since } = s.hers;
      const spread = does === 'covers' ? (world.time - since) / LONG.covers : all === 'bench' ? 1 : 0;
      blanket.visible = spread > 0.3;
      const t = smoothstep(0.3, 0.95, spread);
      const seat = crateAt(0, 2);
      blanket.position.set(seat.x, CRATE.deep + 0.42 * (1 - t), 0);
      blanket.scale.set(1, 1, lerp(0.4, 1, t));
      supper.visible = does === 'done' && s.at === 'stands';
      supper.position.y = HIGH;
    };

    return {
      frame({ alpha, world }) {
        const s = world.state(Table);
        const now = world.time - (1 - alpha) * TICK;
        const [who, rolled] = bearer(world, s, alpha);
        const at = poseOf(pose, { ...s, rolled }, now, who);
        table.root.visible = at !== undefined && far(at.p.x, at.p.z) < SEEN;
        if (at && table.root.visible) {
          table.root.position.set(at.p.x, at.p.y, at.p.z);
          table.root.quaternion.set(at.q.x, at.q.y, at.q.z, at.q.w);
          own.visible = s.leg;
          const under = tinsUnder(s, world.time);
          for (const [i, tin] of tins.entries()) tin.visible = i < under;
        }
        lost.visible = s.fell !== null && far(s.fell.p.x, s.fell.p.z) < SEEN * 2;
        if (s.fell && lost.visible) falls(s.fell, world, now);
        seats(world, s);
      },
    };
  },
});
