import {
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  Frustum,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  Sphere,
  Vector2,
  Vector3,
} from 'three';
import { PLACES } from '#features/places/api.ts';
import { FLOWER_STRIDE, flowersIn } from '#world/drifts.ts';
import type { Site } from '#world/site.ts';
import { defineView } from '#view/feature.ts';
import { Bed } from './view/bed.ts';
import { FLOWER_VERTEX, GRASS_VERTEX, PLANT_FRAGMENT } from './view/plants.glsl.ts';

/** Metres up to which a flower has all its petals. */
const PETALS = 24;
/** Metres between flowers where they stand closest. */
const FLOWER_STEP = 0.62;

/** Joins the rows of a strip that ends in a point: two corners a row, one at the tip. */
const strip = (index: number[], first: number, rows: number): void => {
  for (let s = 0; s < rows; s++) {
    const a = first + s * 2;
    if (s === rows - 1) index.push(a, a + 1, a + 2);
    else index.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
};

/** Tufts for a whole block of cells. Every corner knows its cell, its blade and where on the blade it is. */
const turf = (per: number, blades: number, rows: number): InstancedBufferGeometry => {
  const at: number[] = [];
  const index: number[] = [];
  for (let y = 0; y < per; y++)
    for (let x = 0; x < per; x++)
      for (let b = 0; b < blades; b++) {
        strip(index, at.length / 4, rows);
        for (let s = 0; s < rows; s++) at.push(x, y, b, s * 3, x, y, b, s * 3 + 2);
        at.push(x, y, b, rows * 3 + 1);
      }
  const g = new InstancedBufferGeometry();
  g.setAttribute('aBlade', new BufferAttribute(new Uint8Array(at), 4));
  g.setIndex(index);
  return g;
};

/** One flower: a stem and petals, or only petals. */
const flower = (petals: number, rows: number): InstancedBufferGeometry => {
  const at: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < petals; b++) {
    strip(index, at.length / 4, rows);
    for (let s = 0; s < rows; s++) at.push(b, s / rows, -1, petals, b, s / rows, 1, petals);
    at.push(b, 1, 0, petals);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('aBlade', new BufferAttribute(new Float32Array(at), 4));
  g.setIndex(index);
  return g;
};

/** Where the blocks of a bed lie, and which of them are in sight. */
class Blocks {
  readonly bed: Bed;
  readonly #heights: Float32Array;
  readonly #ball = new Sphere();

  constructor(bed: Bed) {
    this.bed = bed;
    this.#heights = new Float32Array(bed.blocks ** 2);
  }

  /** Follows the eye. True if any block is another one now. */
  follow(eye: Vector3, height: (x: number, z: number) => number): boolean {
    const { bed } = this;
    if (!bed.follow(eye)) return false;
    for (let i = 0; i < this.#heights.length; i++)
      this.#heights[i] = height(
        (bed.x + (i % bed.blocks) + 0.5) * bed.side,
        (bed.z + Math.floor(i / bed.blocks) + 0.5) * bed.side,
      );
    return true;
  }

  /** Every block in sight that is not further than `to` and not wholly nearer than `from`, with its distance. */
  each(
    sight: Frustum,
    eye: Vector3,
    from: number,
    to: number,
    visit: (i: number, x: number, z: number, d: number) => void,
  ): void {
    const { bed } = this;
    const ball = this.#ball;
    // A block on a slope reaches higher than its middle, and what grows on it higher still.
    ball.radius = bed.side * 0.9 + 1;
    for (let i = 0; i < this.#heights.length; i++) {
      const x = bed.x + (i % bed.blocks);
      const z = bed.z + Math.floor(i / bed.blocks);
      ball.center.set((x + 0.5) * bed.side, this.#heights[i]!, (z + 0.5) * bed.side);
      const d = ball.center.distanceTo(eye);
      if (d - ball.radius > to || d + ball.radius < from || !sight.intersectsSphere(ball)) continue;
      visit(i, x, z, d);
    }
  }
}

/** A list of numbers for whatever is drawn many times, filled anew for every picture. */
class List {
  readonly #a: InstancedBufferAttribute;
  readonly #g: InstancedBufferGeometry;
  readonly mesh: Mesh;
  #n = 0;

  constructor(
    g: InstancedBufferGeometry,
    name: string,
    size: number,
    most: number,
    material: Mesh['material'],
  ) {
    this.#a = new InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(DynamicDrawUsage);
    g.setAttribute(name, this.#a);
    this.#g = g;
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }

  add(from: ArrayLike<number>): void {
    if (this.#n + from.length > this.#a.array.length) return;
    this.#a.array.set(from, this.#n);
    this.#n += from.length;
  }

  send(): void {
    this.#a.clearUpdateRanges();
    this.#a.addUpdateRange(0, this.#n);
    this.#a.needsUpdate = this.#n > 0;
    this.#g.instanceCount = this.#n / this.#a.itemSize;
    this.mesh.visible = this.#n > 0;
    this.#n = 0;
  }
}

export default defineView({
  id: 'grass',
  order: 40,
  create({ stage, sim }) {
    const { grassReach: reach, grassStep: step } = stage.quality;
    if (reach === 0) return {};
    const height = (x: number, z: number): number => stage.land.terrain.height(x, z);

    const grasses = [
      { name: 'grass', from: 0, to: reach * 0.42, step, blades: 9, rows: 3, wide: '1.0' },
      {
        name: 'grass beyond',
        from: reach * 0.36,
        to: reach,
        step: step * 1.75,
        blades: 7,
        rows: 1,
        wide: '1.9',
      },
    ].map((k) => {
      const blocks = new Blocks(new Bed(stage, k.to, k.step, 8));
      const material = stage.material({
        name: k.name,
        vertex: GRASS_VERTEX,
        fragment: PLANT_FRAGMENT,
        side: DoubleSide,
        uniforms: { ...blocks.bed.uniforms, uBand: { value: new Vector2(k.from, k.to) } },
        defines: { WIDE: k.wide, BLADES: k.blades.toFixed(1), SEGMENTS: k.rows.toFixed(1) },
      });
      const list = new List(turf(8, k.blades, k.rows), 'aBlock', 2, blocks.bed.blocks ** 2, material);
      stage.scene.add(list.mesh);
      return { ...k, blocks, list };
    });

    const far = reach * 1.1;
    const meadow = new Blocks(new Bed(stage, far, FLOWER_STEP, 16));
    const look = { value: new Vector2() };
    const low = { value: new Vector3() };
    const high = { value: new Vector3() };
    const flowers = [
      { name: 'flowers', from: 0, to: Math.min(PETALS, far), petals: 15, rows: 2, size: '1.0', most: 6000 },
      { name: 'flowers beyond', from: PETALS * 0.9, to: far, petals: 5, rows: 1, size: '1.7', most: 20000 },
    ].map((k) => {
      const material = stage.material({
        name: k.name,
        vertex: FLOWER_VERTEX,
        fragment: PLANT_FRAGMENT,
        side: DoubleSide,
        uniforms: {
          ...meadow.bed.uniforms,
          uBand: { value: new Vector2(k.from, k.to) },
          uFlower: look,
          uFlowerLow: low,
          uFlowerHigh: high,
        },
        defines: { SIZE: k.size, ...(k.from > 0 ? { FAR: 1 } : {}) },
      });
      const list = new List(flower(k.petals, k.rows), 'aFlower', FLOWER_STRIDE, k.most, material);
      stage.scene.add(list.mesh);
      return { ...k, list };
    });

    const sites = [...sim.world.content(PLACES).values()].map((p) => p.site).filter((s) => s.flower);
    let site: Site | undefined;
    /** Flowers of every block in the bed, so that flying on by one row only looks for those in that row. */
    let known = new Map<string, readonly number[]>();
    let beds: (readonly number[])[] = [];

    /** Settlements are far apart and flowers are only drawn close by, so those of the nearest one are enough. */
    const nearest = (eye: Vector3): Site | undefined => {
      let best: Site | undefined;
      let least = Infinity;
      for (const s of sites) {
        const d = Math.hypot(s.x - eye.x, s.z - eye.z);
        if (d < least && d < s.flower!.to + far) [best, least] = [s, d];
      }
      return best;
    };

    const sight = new Frustum();
    const matrix = new Matrix4();
    // Just before the picture is drawn, because it depends on where the camera ends up.
    stage.before.add(() => {
      if (!stage.drawing) return;
      const cam = stage.camera;
      const eye = cam.position;
      cam.updateMatrixWorld();
      sight.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const above = eye.y - height(eye.x, eye.z);

      for (const k of grasses) {
        if (above < k.to) {
          k.blocks.follow(eye, height);
          k.blocks.each(sight, eye, k.from * 0.8, k.to, (_, x, z) => k.list.add([x * 8, z * 8]));
        }
        k.list.send();
      }

      const next = above < far ? nearest(eye) : undefined;
      if (next) {
        const { bed } = meadow;
        const moved = meadow.follow(eye, height);
        if (next !== site) {
          known.clear();
          const f = next.flower!;
          look.value.set(f.tall, f.petal);
          low.value.fromArray(f.low);
          high.value.fromArray(f.high);
        }
        if (moved || next !== site) {
          const kept = new Map<string, readonly number[]>();
          beds = Array.from({ length: bed.blocks ** 2 }, (_, i) => {
            const x = bed.x + (i % bed.blocks);
            const z = bed.z + Math.floor(i / bed.blocks);
            const key = `${x},${z}`;
            const found = known.get(key) ?? flowersIn(next, x, z, bed.per, bed.cell);
            kept.set(key, found);
            return found;
          });
          known = kept;
        }
        site = next;
        meadow.each(sight, eye, 0, far, (i, _x, _z, d) => {
          for (const k of flowers) if (d - bed.side < k.to && d + bed.side > k.from) k.list.add(beds[i]!);
        });
      }
      for (const k of flowers) k.list.send();
    });
    return {};
  },
});
