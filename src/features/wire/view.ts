import { Matrix4, Quaternion, Vector2, Vector3 } from 'three';
import { clamp, damp, dampAngle, quat, smoothstep, TAU, vec3, type Vec3, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { between } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import type { Stage } from '#view/stage.ts';
import { WireMesh } from '#view/wires.ts';
import { Wire, WOUND } from './api.ts';
import { drumOf, type Drum } from './drum.ts';
import { GAP } from './gap.ts';
import { topAt } from './table.ts';
import { Strand, type Around } from './view/strand.ts';

/** Metres from which nobody sees a wire any more. */
const REACH = 850;
/** How bright new copper is. Less than nothing says that it is new. */
const NEW = -1;
/** From where it leaves the drum to where it is clear of the cheeks, metres. How far to the sides it runs off. */
const CLEAR = 0.62;
const SIDE = 0.24;
/** Turns that lie beside each other in one layer. */
const TURNS = 27;
/** Seconds for which a wire that came off falls and comes to rest. */
const FALLS = 24;

/** Emil's handkerchiefs, metres from his end. The last one comes off the drum before it is over the other side. */
const RAGS = [9, 21, 33, 45, 57] as const;

const p = vec3();
const q = quat();
const turned = new Quaternion();
const to = new Vector3();
/** Where it leaves the drum, and where it is clear of it. */
const off = new Vector3();
const clear = new Vector3();
const first = new Vector3();
const middle = new Vector3();
const from = new Vector3();
const until = new Vector3();

/** It comes over the top of the drum towards −z, and from below it towards +z. That is how it was wound. */
const leave = ({ body }: Drum, alpha: number, angle: number, next: Vec3): void => {
  between(body, alpha, p, q);
  turned.set(q.x, q.y, q.z, q.w).invert();
  to.set(next.x - p.x, next.y - p.y, next.z - p.z).applyQuaternion(turned);
  const { radius, axle } = WOUND;
  to.y -= axle;
  const far = Math.max(radius * 1.05, Math.hypot(to.y, to.z));
  const at = Math.atan2(to.y, to.z) - Math.acos(radius / far);
  // From one cheek to the other and back, turn by turn.
  const layer = (angle / (2 * Math.PI * TURNS) + 0.27) % 2;
  off.set(SIDE * (1 - 2 * Math.abs(1 - layer)), radius * Math.sin(at), radius * Math.cos(at));
  clear.subVectors(to, off);
  clear.multiplyScalar(CLEAR / Math.max(CLEAR, Math.hypot(clear.y, clear.z))).add(off);
  clear.x = clamp(clear.x, -SIDE, SIDE);
  turned.invert();
  for (const spot of [off, clear]) {
    spot.y += axle;
    spot.applyQuaternion(turned);
    spot.set(spot.x + p.x, spot.y + p.y, spot.z + p.z);
  }
};

const aroundIn = (world: World, stage: Stage): Around => {
  const ground = world.use(Ground);
  return {
    floor: (x, z, y) => ground.height(x, z, y),
    wind: (out, at) => {
      windAt(out, world, at);
    },
    wash: (out, x, y, z) => {
      stage.wash(out, x, y, z);
    },
  };
};

/** One curve for each of its points, from half way before to half way after. */
const draw = (mesh: WireMesh, points: readonly Vector3[]): void => {
  for (let i = 0; i < points.length; i++) {
    const [a, b, c] = [points[i - 1], points[i]!, points[i + 1]];
    if (a) from.addVectors(a, b).multiplyScalar(0.5);
    else from.copy(b);
    if (c) until.addVectors(b, c).multiplyScalar(0.5);
    else until.copy(b);
    // At its ends it goes straight.
    if (a && c) middle.copy(b);
    else middle.addVectors(from, until).multiplyScalar(0.5);
    mesh.add(from, middle, until, 0, 0.5, NEW);
  }
};

const air = vec3();
const gust = { x: 0, z: 0 };
const spot = new Vector3();
const along = new Vector3();
const own = new Matrix4();
const turns = new Quaternion();
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

/** The wire that runs off the drum, the one that came off, and what Dagny has taken off the drum before. */
export default defineView({
  id: 'wire',
  order: 64,
  async create({ stage, assets }) {
    const [solids, slung, freight] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/slung.glb'),
      assets.model('places/freight.glb'),
    ]);
    const mesh = new WireMesh(stage, 160);
    let strand: Strand | undefined;
    /** One that came down. When it was torn in the middle, both ends are still fast. */
    let fallen: { readonly strand: Strand; readonly ends?: readonly [Vec3, Vec3]; age: number } | undefined;

    const near = { reach: { near: true, mid: true } } as const;
    const flat = solids.build(freight, { ...near, only: ['table-top'] }).root;
    const table = solids.build(freight, { ...near, only: ['table'] }).root;
    stage.scene.add(flat, table);
    const lay = (world: World): void => {
      const at = topAt(world);
      const { on } = world.state(Wire).top;
      flat.visible = on === 'awning';
      table.visible = on === 'crates';
      const model = on === 'crates' ? table : flat;
      if (!at || model.position.x === at.x) return;
      model.position.set(at.x, world.use(Ground).height(at.x, at.z), at.z);
      model.rotation.y = -at.heading;
    };

    const waves = { value: new Vector2(0, 0.5) };
    const rags = solids.many(slung, 'rag', RAGS.length, { ...near, uniforms: { uFlag: waves } });
    rags.count = 0;
    stage.scene.add(rags);
    /** Which way each of them flies, a compass heading. */
    const flies = RAGS.map(() => 0);
    const wave = (world: World, dt: number, wire: Strand | undefined): void => {
      rags.count = 0;
      let blows = 0;
      for (const [i, metres] of RAGS.entries()) {
        if (!wire || metres > wire.long - 0.8) break;
        wire.at(metres, spot, along);
        if (i === 0 || rags.count % 2 === 0) windAt(air, world, spot);
        stage.wash(gust, spot.x, spot.y, spot.z);
        const [x, z] = [air.x + gust.x, air.z + gust.z];
        blows = Math.max(blows, Math.hypot(x, z));
        flies[i] = dampAngle(flies[i]!, Math.atan2(x, -z), 2.4, dt);
        turns.setFromAxisAngle(UP, -flies[i]);
        rags.setMatrixAt(rags.count++, own.compose(spot, turns, ONE));
      }
      if (rags.count === 0) return;
      rags.instanceMatrix.needsUpdate = true;
      const live = damp(waves.value.y, smoothstep(0.8, 6, blows), 1.6, dt);
      waves.value.set((waves.value.x + dt * (4 + 2.6 * blows)) % (10 * TAU), live);
    };

    return {
      reset() {
        strand = fallen = undefined;
      },
      event(e) {
        if (e.type !== 'telegraph:cut' || e.data.id !== GAP || !strand) return;
        const [a, b] = [strand.points[0]!, strand.points.at(-1)!];
        fallen = { strand, ends: [vec3(a.x, a.y, a.z), vec3(b.x, b.y, b.z)], age: 0 };
        strand.tear(e.data);
        strand = undefined;
      },
      frame({ dt, alpha, world }) {
        const s = world.state(Wire);
        const { strung } = s;
        const eye = stage.camera.position;
        const around = aroundIn(world, stage);
        mesh.begin();
        if (!strung) {
          if (strand) fallen = { strand, age: 0 };
          strand = undefined;
        } else if (eye.distanceTo(first.set(strung.first.x, strung.first.y, strung.first.z)) > REACH)
          strand = undefined;
        else {
          const d = strung.last ? undefined : drumOf(world);
          if (d) {
            leave(d, alpha, s.turned, strand?.points.at(-2) ?? strung.first);
            mesh.add(off, middle.addVectors(off, clear).multiplyScalar(0.5), clear, 0, 0.5, NEW);
          }
          const last: Vec3 = strung.last ?? (d ? clear : strung.first);
          if (!strand) {
            strand = new Strand();
            strand.lay(strung.first, last, strung.out, around);
          }
          strand.frame(dt, strung.first, last, strung.out, around);
          draw(mesh, strand.points);
          if (fallen?.ends) fallen = undefined;
        }
        if (fallen) {
          fallen.age += dt;
          const { strand: s, ends: [a, b] = [] } = fallen;
          // What still hangs somewhere goes on swinging.
          if (a || fallen.age < FALLS) s.frame(dt, a, b, s.long, around);
          for (const piece of s.pieces) draw(mesh, piece);
          if (eye.distanceTo(fallen.strand.points[0]!) > REACH) fallen = undefined;
        }
        mesh.end();
        wave(world, dt, strand ?? fallen?.strand);
        lay(world);
      },
    };
  },
});
