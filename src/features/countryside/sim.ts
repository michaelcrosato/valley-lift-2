import { defineSim } from '#kernel/index.ts';
import { eachNear, FARM_KINDS, FARM_STRIDE, farmOf, type FarmKind } from '#world/farm.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import type { ColliderDesc, Rapier, SolidKind } from '#features/physics/api.ts';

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

export default defineSim({
  id: 'countryside',
  requires: ['ground'],
  content: [
    STANDING.entry('farm', (world, x, z) => {
      const near: Standing[] = [];
      eachNear(farmOf(world.use(Ground).terrain), x, z, REACH, (t, o) => {
        if ((t[o]! - x) ** 2 + (t[o + 2]! - z) ** 2 > REACH * REACH) return;
        const shape = SHAPES[FARM_KINDS[t[o + 3]!]!];
        if (shape) near.push({ key: `farm ${o}`, kind: shape.kind, shapes: shapesOf(t, o, shape) });
      });
      return near;
    }),
  ],
});
