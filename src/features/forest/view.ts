import {
  BufferAttribute,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Sphere,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { WORLD_SIZE } from '#world/layout.ts';
import { TREE_STRIDE, TREE_TILE, treesInTile } from '#world/scatter.ts';
import { defineView } from '#view/feature.ts';
import { ORDER } from '#view/order.ts';
import {
  FAR_FRAGMENT,
  FAR_VERTEX,
  SHADE_FRAGMENT,
  SHADE_VERTEX,
  TREE_FRAGMENT,
  TREE_VERTEX,
} from './view/tree.glsl.ts';

/** The order is the one in src/world/scatter.ts. */
const KINDS = ['spruce', 'spire', 'larch', 'birch', 'poplar', 'snag', 'hazel', 'thorn'] as const;
type Info = Record<(typeof KINDS)[number], { size: number; middle: number }>;

/** Tiles on one side of a block. Distant trees are drawn a block at a time. */
const PER_BLOCK = 4;
const BLOCK = TREE_TILE * PER_BLOCK;
const BLOCKS = WORLD_SIZE / BLOCK;
/** Metres up to which light falls on every pixel of a twig. Beyond, it is worked out at its corners. */
const CLOSE = 28;

interface Block {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  readonly shade: Mesh;
  readonly count: number;
  readonly thin: Vector2;
}

/** The most trees of one kind and level that are looked through to find the nearest. */
const FOUND = 4096;

/** The trees of one kind to draw as models in this picture. */
class Batch {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  readonly #place: InstancedBufferAttribute;
  readonly #look: InstancedBufferAttribute;
  readonly #most: number;
  readonly #tiles: Float32Array[] = [];
  readonly #at = new Uint32Array(FOUND);
  /** For each its distance and its number in one, so that they can be put in order by the one and found by the other. */
  readonly #order = new Uint32Array(FOUND);
  #count = 0;

  constructor(model: BufferGeometry, material: Mesh['material'], most: number) {
    this.#most = most;
    const g = new InstancedBufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) g.setAttribute(name, model.getAttribute(name));
    g.setAttribute('aSun', model.getAttribute('_sun'));
    g.setIndex(model.getIndex());
    this.#place = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
    this.#look = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('aPlace', this.#place);
    g.setAttribute('aLook', this.#look);
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.trees;
  }

  /** The tree at `o` of a tile, `d` metres away. */
  add(t: Float32Array, o: number, d: number): void {
    if (this.#count >= FOUND) return;
    const i = this.#count++;
    this.#tiles[i] = t;
    this.#at[i] = o;
    this.#order[i] = Math.floor(d * 16) * FOUND + i;
  }

  send(): void {
    // The nearest first: they hide those behind them before any work goes into those.
    const order = this.#order.subarray(0, this.#count).sort();
    const n = Math.min(this.#count, this.#most);
    for (let k = 0; k < n; k++) {
      const i = order[k]! % FOUND;
      const t = this.#tiles[i]!;
      const o = this.#at[i]!;
      this.#place.setXYZW(k, t[o]!, t[o + 1]!, t[o + 2]!, t[o + 3]!);
      this.#look.setXYZW(k, t[o + 4]!, t[o + 5]!, t[o + 6]!, 0);
    }
    for (const a of [this.#place, this.#look]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = n > 0;
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    this.#count = 0;
  }
}

export default defineView({
  id: 'forest',
  order: 20,
  async create({ stage, assets }) {
    const { quality, renderer, scene } = stage;
    const farSize = quality.id === 'low' || quality.id === 'medium' ? 640 : 1280;
    const [models, info, outline, sheetColour, sheetShape, farColour, farShape] = await Promise.all([
      assets.model('trees/trees.glb'),
      assets.bytes('trees/trees.json').then((b) => JSON.parse(new TextDecoder().decode(b)) as Info),
      // Which part of each far picture has a tree in it. See assets/trees/outline.ts.
      assets.bytes('trees/outline.bin').then((b) => {
        const t = new DataTexture(new Uint8Array(b), 64, KINDS.length * 2);
        t.needsUpdate = true;
        return t;
      }),
      assets.texture('trees/sheet-colour.avif', true),
      assets.texture('trees/sheet-shape.avif', false),
      assets.stack(
        renderer,
        KINDS.map((k) => `trees/far-${k}-colour.avif`),
        farSize,
        true,
        1,
      ),
      assets.stack(
        renderer,
        KINDS.map((k) => `trees/far-${k}-shape.avif`),
        farSize,
        false,
        1,
      ),
    ]);
    /** Small things turn into simpler ones sooner, because they take up fewer pixels. */
    const share = KINDS.map((k) => Math.min(1, Math.max(0.36, info[k].size / 19)));
    const uniforms = {
      uSheetColour: { value: sheetColour },
      uSheetShape: { value: sheetShape },
      uFarColour: { value: farColour },
      uFarShape: { value: farShape },
      uOutline: { value: outline },
      uKind: {
        value: KINDS.map((k, i) => new Vector3(info[k].size, info[k].middle, quality.treeMid * share[i]!)),
      },
    };

    // ---- models, near the camera
    const levels = [
      { name: 'close', model: 'near', from: 0, to: Math.min(CLOSE, quality.treeNear), most: 150 },
      { name: 'near', model: 'near', from: CLOSE, to: quality.treeNear, most: 500, corners: true },
      { name: 'mid', model: 'mid', from: quality.treeNear, to: quality.treeMid, most: 3000, corners: true },
    ].filter((l) => l.to > l.from);
    const batches = levels.map((level) =>
      KINDS.map((kind, i) => {
        const range = new Vector2(level.from, level.to).multiplyScalar(share[i]!);
        const material = stage.material({
          name: `tree ${level.name}`,
          vertex: TREE_VERTEX,
          fragment: TREE_FRAGMENT,
          uniforms: { ...uniforms, uRange: { value: range } },
          side: DoubleSide,
          coverage: quality.samples > 0,
          defines: {
            ...(quality.samples > 0 ? { SAMPLES: quality.samples } : {}),
            ...(level.corners ? { CORNERS: 1 } : {}),
          },
        });
        const model = models.scene.getObjectByName(`${kind}-${level.model}`) as Mesh;
        const b = new Batch(model.geometry, material, level.most);
        scene.add(b.mesh);
        return b;
      }),
    );

    // ---- pictures, everywhere else
    const quad = {
      corner: new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2),
      index: new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1),
    };
    const shadeMaterial = stage.shadowMaterial({
      name: 'tree',
      vertex: SHADE_VERTEX,
      fragment: SHADE_FRAGMENT,
      uniforms,
    });
    const tiles = new Map<number, Float32Array>();
    const blocks: Block[] = [];
    const perSide = WORLD_SIZE / TREE_TILE;

    const plant = (bx: number, bz: number): void => {
      const parts: Float32Array[] = [];
      for (let j = 0; j < PER_BLOCK; j++)
        for (let i = 0; i < PER_BLOCK; i++) {
          const tx = bx * PER_BLOCK + i;
          const tz = bz * PER_BLOCK + j;
          const t = treesInTile(stage.land.terrain, tx, tz);
          tiles.set(tz * perSide + tx, t);
          parts.push(t);
        }
      const count = parts.reduce((a, t) => a + t.length / TREE_STRIDE, 0);
      if (count === 0) return;
      const place = new Float32Array(count * 4);
      const look = new Float32Array(count * 4);
      // Shuffled, so that drawing the first half of the list thins the wood evenly.
      const step = Math.max(1, Math.round(count * 0.618));
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      let stride = step;
      while (gcd(stride, count) !== 1) stride++;
      let k = 0;
      let low = Infinity;
      let high = -Infinity;
      for (const t of parts)
        for (let o = 0; o < t.length; o += TREE_STRIDE) {
          const at = ((k++ * stride) % count) * 4;
          for (let c = 0; c < 4; c++) place[at + c] = t[o + c]!;
          for (let c = 0; c < 3; c++) look[at + c] = t[o + 4 + c]!;
          low = Math.min(low, t[o + 1]!);
          high = Math.max(high, t[o + 1]!);
        }
      const g = new InstancedBufferGeometry();
      g.setAttribute('corner', quad.corner);
      g.setIndex(quad.index);
      g.setAttribute('aPlace', new InstancedBufferAttribute(place, 4));
      g.setAttribute('aLook', new InstancedBufferAttribute(look, 4));
      g.instanceCount = count;
      const centre = new Vector3(
        (bx + 0.5) * BLOCK - WORLD_SIZE / 2,
        (low + high) / 2 + 10,
        (bz + 0.5) * BLOCK - WORLD_SIZE / 2,
      );
      g.boundingSphere = new Sphere(centre, Math.hypot(BLOCK * 0.72, (high - low) / 2 + 12));
      const thin = new Vector2(1, 1);
      const mesh = new Mesh(
        g,
        stage.material({
          name: 'tree far',
          vertex: FAR_VERTEX,
          fragment: FAR_FRAGMENT,
          uniforms: { ...uniforms, uThin: { value: thin } },
          side: DoubleSide,
          coverage: quality.samples > 0,
          defines: quality.samples > 0 ? { SAMPLES: quality.samples } : {},
        }),
      );
      mesh.renderOrder = ORDER.woods;
      scene.add(mesh);
      const shade = stage.cast(new Mesh(g, shadeMaterial), mesh, { mid: true, far: true });
      blocks.push({ mesh, shade, count, thin });
    };

    for (let bz = 0; bz < BLOCKS; bz++) {
      for (let bx = 0; bx < BLOCKS; bx++) plant(bx, bz);
      // Let the loading screen move.
      await new Promise((r) => setTimeout(r));
    }

    const ball = new Sphere(new Vector3(), 0);
    stage.choose.add(() => {
      const eye = stage.camera.position;
      const reach = quality.treeMid;
      const lo = (v: number): number => Math.max(0, Math.floor((v - reach + WORLD_SIZE / 2) / TREE_TILE));
      const hi = (v: number): number =>
        Math.min(perSide - 1, Math.floor((v + reach + WORLD_SIZE / 2) / TREE_TILE));
      for (let tz = lo(eye.z); tz <= hi(eye.z); tz++)
        for (let tx = lo(eye.x); tx <= hi(eye.x); tx++) {
          const t = tiles.get(tz * perSide + tx);
          if (!t) continue;
          for (let o = 0; o < t.length; o += TREE_STRIDE) {
            const dx = t[o]! - eye.x;
            const dy = t[o + 1]! - eye.y;
            const dz = t[o + 2]! - eye.z;
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const kind = t[o + 5]!;
            const near = share[kind]!;
            if (d > reach * near) continue;
            const s = t[o + 3]!;
            const { size, middle } = info[KINDS[kind]!];
            ball.center.set(t[o]!, t[o + 1]! + middle * s, t[o + 2]);
            ball.radius = size * 0.55 * s;
            if (!stage.sight.intersectsSphere(ball)) continue;
            // Each level is all there before the one closer to the eye starts to go.
            levels.forEach((l, i) => {
              if (d < l.to * near && d > l.from * near * 0.86) batches[i]![kind]!.add(t, o, d);
            });
          }
        }
      for (const level of batches) for (const b of level) b.send();

      for (const b of blocks) {
        const s = b.mesh.geometry.boundingSphere!;
        const d = Math.max(0, s.center.distanceTo(eye) - s.radius);
        // Fewer, larger trees far away. The ground takes on their colour to match.
        const keep = d < 900 ? 1 : d < 1800 ? 0.6 : d < 3400 ? 0.34 : d < 6000 ? 0.18 : 0;
        b.mesh.visible = keep > 0;
        b.shade.visible = d < 700;
        b.thin.y = Math.min(1.75, 1 / Math.sqrt(Math.max(keep, 0.05)));
        b.mesh.geometry.instanceCount = b.shade.visible ? b.count : Math.ceil(b.count * keep);
      }
    });
    return {};
  },
});
