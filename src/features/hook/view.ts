import { Box3, Matrix4, Quaternion, Vector3, type Group } from 'three';
import { lerp, quat, rotate3, smoothstep, unrotate3, vec3, type Entity } from '#kernel/index.ts';
import { AIRFRAMES, Craft, Pilot } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { coil, hung, Rope, type Floor } from '#view/rope.ts';
import { solidsFor, type Built } from '#view/solid.ts';
import { hookOf, LOADS, Slung, type Hull } from './api.ts';

/** How fast a ring gets into a hand, and from the hand into the hook, m/s. */
const PASSES = 3.4;

interface Shown {
  readonly name: string;
  readonly model: Built;
  readonly rope: Rope;
  readonly ring: Group;
  /** How big it is, in its own axes. */
  readonly box: Box3;
  /** What has its ring, since how many seconds, and where that was before. */
  by: 'ground' | 'hand' | 'hook';
  since: number;
  readonly from: Vector3;
}

const p = vec3();
const q = quat();
const eye = vec3();
const top = vec3();
const wind = vec3();
const air = vec3();
const x = new Vector3();
const y = new Vector3();
const z = new Vector3();
const turn = new Matrix4();
const held = new Quaternion();

/** In a boat a rope lies on her boards, and goes over her bow. */
const aboard =
  (hull: Hull, { p, q }: Pick<BodyData, 'p' | 'q'>, land: Floor): Floor =>
  (x, z, y) => {
    const at = unrotate3(vec3(), q, vec3(x - p.x, 0, z - p.z));
    const bow = -at.z > hull.long / 2;
    if (Math.abs(at.x) > hull.wide / 2 || Math.abs(at.z) > hull.long / 2 + (bow ? 0.4 : 0))
      return land(x, z, y);
    at.y = bow ? hull.bow : hull.deck;
    return Math.max(land(x, z, y), p.y + rotate3(at, q, at).y);
  };

/** Loads, and the ropes they hang on. A load is the part of places/slung.glb that has its name. */
export default defineView({
  id: 'hook',
  order: 63,
  async create({ stage, assets }) {
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/slung.glb')]);
    const shown = new Map<Entity, Shown>();

    const drop = (e: Entity, s: Shown): void => {
      stage.drop(s.model.root);
      stage.drop(s.ring);
      stage.drop(s.rope.mesh);
      shown.delete(e);
    };

    return {
      reset() {
        for (const [e, s] of shown) drop(e, s);
      },
      event(e) {
        if (e.type === 'hook:taut') shown.get(e.data.load)?.rope.pluck(e.data.speed);
      },
      frame({ dt, alpha, world }) {
        const ground = world.use(Ground);
        const land: Floor = (x, z, y) => ground.height(x, z, y);
        for (const [e, s] of shown) if (!world.exists(e)) drop(e, s);
        const pilots = world.state(Pilot).craft;
        stage.towed = undefined;
        for (const [e, slung, body] of world.query(Slung, Body)) {
          const load = world.define(LOADS, slung.kind);
          const look = load.look?.(world, e) ?? {};
          const name = look.model ?? slung.kind;
          between(body, alpha, p, q);
          const floor = load.hull ? aboard(load.hull, { p: { ...p }, q: { ...q } }, land) : land;
          rotate3(eye, q, look.eye ?? load.eye);
          eye.x += p.x;
          eye.y += p.y;
          eye.z += p.z;

          let s = shown.get(e);
          if (s && s.name !== name) {
            drop(e, s);
            s = undefined;
          }
          if (!s) {
            const model = solids.build(file, { only: [name] });
            const ring = solids.build(file, { only: ['ring'] }).root;
            const rope = new Rope(stage, load.line);
            const box = new Box3().setFromObject(model.root).expandByScalar(0.12);
            s = { name, model, ring, rope, box, by: 'ground', since: 0, from: new Vector3() };
            stage.scene.add(model.root, ring);
            const by = slung.craft === null ? undefined : hookOf(vec3(), world, slung.craft);
            rope.lay(by && slung.up ? hung(eye, by) : coil(eye, slung.ring, load.line, floor));
            shown.set(e, s);
          }
          s.model.root.position.set(p.x, p.y, p.z);
          s.model.root.quaternion.set(q.x, q.y, q.z, q.w);
          s.model.root.scale.setScalar(look.size ?? 1);
          for (const [part_, { turn, tall, shown: there }] of Object.entries(look.parts ?? {})) {
            const part = s.model.find(part_);
            if (part && turn !== undefined) part.rotation.x = turn;
            if (part && tall !== undefined) part.scale.y = Math.max(0.01, tall);
            if (part && there !== undefined) part.visible = there;
          }

          s.rope.mesh.visible = s.ring.visible = look.line !== false;
          if (look.line === false) continue;
          windAt(wind, world, eye);
          air.x = wind.x - body.v.x;
          air.z = wind.z - body.v.z;
          const craft = slung.craft === null ? undefined : world.get(slung.craft, Craft);
          const by = craft && world.define(AIRFRAMES, craft.airframe).hook;
          // It is taken from where it lies, and goes from the hand to the hook. Neither happens at once.
          const has = by ? 'hook' : slung.held ? 'hand' : 'ground';
          if (s.by !== has) {
            s.by = has;
            s.since = 0;
            s.from.copy(s.rope.points.at(-1)!);
          }
          s.since += dt;
          const pass = (): void => {
            const k = smoothstep(0, Math.max(0.25, s.from.distanceTo(top) / PASSES), s.since);
            top.x = lerp(s.from.x, top.x, k);
            top.y = lerp(s.from.y, top.y, k);
            top.z = lerp(s.from.z, top.z, k);
          };
          if (by) {
            if (slung.craft === pilots) stage.towed = { of: s.model.root, box: s.box };
            between(world.need(slung.craft!, Body), alpha, p, q);
            rotate3(top, q, by);
            top.x += p.x;
            top.y += p.y;
            top.z += p.z;
            if (!slung.up) pass();
            s.rope.frame(dt, eye, top, floor, air);
          } else if (slung.held) {
            Object.assign(top, slung.ring);
            pass();
            s.rope.frame(dt, eye, top, floor, wind);
          } else s.rope.frame(dt, eye, undefined, floor, wind);

          // The ring goes on where the rope ends, in the hook or on the grass.
          const [end, before] = [s.rope.points.at(-1)!, s.rope.points.at(-2)!];
          y.subVectors(end, before).normalize();
          x.set(1, 0, 0).applyQuaternion(held.set(q.x, q.y, q.z, q.w));
          z.crossVectors(x, y).normalize();
          x.crossVectors(y, z);
          s.ring.quaternion.setFromRotationMatrix(turn.makeBasis(x, y, z));
          s.ring.position.copy(end);
        }
      },
    };
  },
});
