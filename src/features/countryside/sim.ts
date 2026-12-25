import {
  add3,
  defineService,
  defineSim,
  rotate3,
  set3,
  TICK_HZ,
  unrotate3,
  vec3,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { eachNear, FARM_KINDS, FARM_STRIDE, farmOf, type FarmKind } from '#world/farm.ts';
import { AIRFRAMES, Craft, washOn, type Airframe } from '#features/flight/api.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import {
  Body,
  push,
  speedAt,
  type BodyData,
  type ColliderDesc,
  type Rapier,
  type SolidKind,
} from '#features/physics/api.ts';
import { ROUND } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { cover, Countryside, COVERS, Kept, Loose, nameOf, SOFT } from './api.ts';
import { round } from './round.ts';

/** Boxes in the thing's own axes: middle, then half sizes. Its front is -z. */
type Box = readonly [x: number, y: number, z: number, hx: number, hy: number, hz: number];
interface Shape {
  readonly kind: SolidKind;
  readonly boxes: readonly Box[];
  /** A roof: half its width and length, and how high its edge and its ridge are. The ridge runs along z. */
  readonly roof?: readonly [hx: number, hz: number, edge: number, ridge: number];
}

const WALL: Shape = { kind: 'building', boxes: [[0, 0.42, 0, 1.5, 0.72, 0.26]] };
const FENCE: Shape = { kind: 'prop', boxes: [[0, 0.55, 0.05, 1.5, 0.6, 0.08]] };

/** What each kind is to bump into. Hay, straw and scarecrows give way. */
const SHAPES: Partial<Record<FarmKind, Shape>> = {
  wall: WALL,
  'wall-fallen': { kind: 'building', boxes: [[0, 0.2, 0, 1.5, 0.42, 0.42]] },
  fence: FENCE,
  'fence-fallen': FENCE,
  gate: { kind: 'prop', boxes: [[0, 0.65, 0, 1.55, 0.7, 0.08]] },
  barn: { kind: 'building', boxes: [[0, 1.3, 0, 2.6, 1.5, 3.1]], roof: [3.2, 3.6, 2.2, 4.35] },
  shelter: { kind: 'building', boxes: [[0, 1.2, 0, 3.6, 1.35, 1.9]] },
  ruin: {
    kind: 'building',
    boxes: [
      [0, 0.4, 0, 3, 0.6, 3.7],
      [-2.4, 1.4, 0, 0.15, 1.2, 3.2],
      [2.4, 1.4, 0, 0.15, 1.2, 3.2],
    ],
  },
  boulder: { kind: 'building', boxes: [[0, 0.28, 0, 0.86, 0.62, 0.7]] },
  slab: { kind: 'building', boxes: [[0, 0.18, 0, 1.1, 0.4, 0.78]] },
  cairn: { kind: 'building', boxes: [[0, 0.28, 0, 1.15, 0.38, 0.9]] },
  trough: { kind: 'prop', boxes: [[0, 0.3, 0, 1.35, 0.32, 0.3]] },
  wagon: { kind: 'prop', boxes: [[0, 1, 0.1, 0.85, 0.9, 1.9]] },
  'wagon-lame': {
    kind: 'prop',
    boxes: [
      [0, 1, 0.1, 0.85, 0.9, 1.9],
      [1.05, 0.5, 0.28, 0.2, 0.5, 0.52],
    ],
  },
  trunks: { kind: 'prop', boxes: [[0, 0.6, 0, 2.3, 0.62, 0.8]] },
};

/** Things are solid this close to whatever moves. */
const REACH = 24;

const shapesOf = (t: Float32Array, o: number, s: Shape) => (r: Rapier) => {
  const [x = 0, y = 0, z = 0, , turn = 0, scale = 1, slope = 0] = t.subarray(o, o + FARM_STRIDE);
  // Along a border only the length changes with the scale.
  const tall = FARM_KINDS[t[o + 3]!]!.match(/^(wall|fence|gate)/) ? 1 : scale;
  const tilt = Math.atan(slope);
  const [sa, ca, sb, cb] = [Math.sin(turn / 2), Math.cos(turn / 2), Math.sin(tilt / 2), Math.cos(tilt / 2)];
  // First tilted about its own z, then turned about the vertical.
  const q = { x: sa * sb, y: sa * cb, z: ca * sb, w: ca * cb };
  const out = (bx: number, by: number, bz: number): [number, number, number] => {
    const px = bx * scale;
    const pz = bz * tall;
    return [
      x + Math.cos(turn) * px + Math.sin(turn) * pz,
      y + by * tall + px * slope,
      z - Math.sin(turn) * px + Math.cos(turn) * pz,
    ];
  };
  const made: ColliderDesc[] = s.boxes.map(([bx, by, bz, hx, hy, hz]) =>
    r.ColliderDesc.cuboid(hx * scale * Math.hypot(1, slope), hy * tall, hz * tall)
      .setTranslation(...out(bx, by, bz))
      .setRotation(q)
      .setFriction(0.7),
  );
  if (s.roof) {
    const [hx, hz, edge, ridge] = s.roof;
    const hull = r.ColliderDesc.convexHull(
      new Float32Array([
        ...[-1, 1].flatMap((i) => [-1, 1].flatMap((j) => out(i * hx, edge, j * hz))),
        ...out(0, ridge, -hz),
        ...out(0, ridge, hz),
      ]),
    );
    if (hull) made.push(hull.setFriction(0.7));
  }
  return made;
};

/** Metres from a helicopter at which hay can still feel it. */
const WASH = 26;
const hub = vec3();
const spot = vec3();
const arm = vec3();
const shove = vec3();

/** What a cloth with a nut in every corner stands, in m/s, and how quickly it is gone in a stronger wind. */
const HOLDS = { stands: 6.5, gives: 0.12 } as const;

/** Whether the body of a craft is in something soft whose top is here. */
const touches = (b: Readonly<BodyData>, a: Airframe, top: Readonly<Vec3>, wide: number): boolean => {
  unrotate3(arm, b.q, set3(arm, top.x - b.p.x, top.y - b.p.y, top.z - b.p.z));
  const feet = a.skids.points;
  return (
    arm.y > Math.min(...feet.map((p) => p.y)) + 0.1 &&
    Math.abs(arm.x) < Math.max(...feet.map((p) => p.x)) + wide * 0.7 &&
    arm.z > Math.min(...feet.map((p) => p.z)) - wide &&
    arm.z < Math.max(...feet.map((p) => p.z)) + wide
  );
};

/** How far the wind has got with what lies over a haycock. It starts again with every game that is loaded. */
const Tugged = defineService<{ readonly tugged: Map<number, number> }>('countryside.tugged');

/** Hay gives way. A rotor strips it, bit by bit, and a helicopter that runs into it takes all of it along. */
const loosen = (world: World, dt: number): void => {
  const here = world.use(Countryside);
  const { farm, left, over } = here;
  const loose = world.state(Loose);
  const { tugged } = world.use(Tugged);
  for (const [e, c, b] of world.query(Craft, Body)) {
    if (c.read.height > WASH) continue;
    const a = world.define(AIRFRAMES, c.airframe);
    add3(hub, rotate3(hub, b.q, a.rotor.hub), b.p);
    eachNear(farm, b.p.x, b.p.z, WASH, (t, o) => {
      const what = FARM_KINDS[t[o + 3]!]!;
      const soft = SOFT[what];
      const i = o / FARM_STRIDE;
      if (!soft || left[i]! <= 0) return;
      const x = t[o]!;
      const z = t[o + 2]!;
      const r2 = (x - hub.x) ** 2 + (z - hub.z) ** 2;
      if (r2 > WASH * WASH) return;
      const scale = t[o + 5]!;
      set3(spot, x, t[o + 1]! + soft.tall * scale, z);

      const above = Math.max(hub.y - spot.y, 0);
      const wind = washOn(c.read.blow, r2, above);
      const hit = touches(b, a, spot, soft.wide * scale);
      const on = COVERS[over[i]! - 1];
      if (on) {
        // What lies over it goes first. Until then nothing happens to the hay.
        const pulled = (tugged.get(i) ?? 0) + HOLDS.gives * Math.max(0, wind - HOLDS.stands) ** 2 * dt;
        if (hit || pulled > 1) {
          tugged.delete(i);
          cover(world, i, null);
          world.emit('countryside:bared', { craft: e, what: on, i, x, y: t[o + 1]!, z });
        } else if (pulled > 0) tugged.set(i, pulled);
        if (!hit) return;
      }
      let lost = soft.gives * Math.max(0, wind - soft.stands) ** 2 * dt;
      if (hit) {
        lost = left[i]!;
        // It takes some push to get it out of the way.
        speedAt(shove, b, spot);
        const k = -soft.mass * scale * lost * TICK_HZ;
        push(b, set3(shove, shove.x * k, shove.y * k, shove.z * k), spot);
      }
      if (lost < 1e-3) return;
      if (left[i]! - lost < soft.falls) lost = left[i]!;
      left[i]! -= lost;
      here.changes++;
      loose.left[nameOf(t, o)] = Math.round(left[i]! * 1000) / 1000;
      world.emit('countryside:loose', { craft: e, what, x, y: t[o + 1]!, z, lost, hit });
      if (left[i]! > 0) return;
      loose.ruined++;
      world.emit('countryside:ruined', { craft: e, what, x, z, count: loose.ruined });
    });
  }
};

/** What stands in the fields and around every place, and what becomes of the hay when you fly low over it. */
export default defineSim({
  id: 'countryside',
  requires: ['ground', 'places', 'flight'],
  states: [Loose, Kept],
  setup(world) {
    const { terrain } = world.use(Ground);
    const sites = [...world.content(PLACES).values()].map((p) => p.site);
    const farm = farmOf(terrain, sites);
    const count = farm.things.length / FARM_STRIDE;
    world.provide(Countryside, {
      farm,
      left: new Float32Array(count).fill(1),
      over: new Uint8Array(count),
      spoilt: new Uint8Array(count),
      changes: 0,
    });
    world.provide(Tugged, { tugged: new Map() });
  },
  resume(world) {
    const { farm, left, over, spoilt } = world.use(Countryside);
    const known = world.state(Loose).left;
    const kept = world.state(Kept);
    for (let i = 0; i < left.length; i++) {
      const o = i * FARM_STRIDE;
      if (!SOFT[FARM_KINDS[farm.things[o + 3]!]!]) continue;
      const name = nameOf(farm.things, o);
      const on = kept.over[name];
      left[i] = known[name] ?? 1;
      over[i] = on ? COVERS.indexOf(on) + 1 : 0;
      spoilt[i] = kept.spoilt[name] ?? 0;
    }
  },
  systems: [{ id: 'countryside.loosen', phase: 'push', every: 0.05, run: loosen }],
  content: [
    ROUND.entry('farm', round),
    STANDING.entry('farm', (world, x, z) => {
      const near: Standing[] = [];
      eachNear(world.use(Countryside).farm, x, z, REACH, (t, o) => {
        if ((t[o]! - x) ** 2 + (t[o + 2]! - z) ** 2 > REACH * REACH) return;
        const shape = SHAPES[FARM_KINDS[t[o + 3]!]!];
        if (shape) near.push({ key: `farm ${o}`, kind: shape.kind, shapes: shapesOf(t, o, shape) });
      });
      return near;
    }),
  ],
});
