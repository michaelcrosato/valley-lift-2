import {
  BufferAttribute,
  Frustum,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  Box3,
  DataUtils,
  DynamicDrawUsage,
  Vector4,
  type Texture,
  type Vector3,
  type WebGLRenderer,
} from 'three';
import { WORLD_SIZE } from '#world/layout.ts';
import type { Terrain } from '#world/terrain.ts';
import { defineView } from '#view/feature.ts';
import { GROUNDS } from '#view/glsl/ground.ts';
import { Pass, picture } from '#view/pass.ts';
import { GROUND_FRAGMENT, GROUND_VERTEX } from './view/ground.glsl.ts';

/** Squares along one side of a tile. */
const QUADS = 32;
/** Side of the smallest tile in metres. Its squares match the height map. */
const LEAF = 128;
const MAX_TILES = 900;
/** The land is mirrored beyond its edge, so there are always more mountains. */
const SPAN = WORLD_SIZE * 3;

/** The average colour of every layer of ground, and 1 / the metres it covers. */
const averages = (renderer: WebGLRenderer, colour: Texture): Vector4[] => {
  const n = GROUNDS.length;
  const target = picture(n, 1);
  const pass = new Pass(
    'ground averages',
    'uniform sampler2DArray uFrom; out vec4 o; void main() { o = textureLod(uFrom, vec3(0.5, 0.5, floor(gl_FragCoord.x)), 12.0); }',
    { uFrom: { value: colour } },
  );
  pass.draw(renderer, target);
  const raw = new Uint16Array(n * 4);
  renderer.readRenderTargetPixels(target, 0, 0, n, 1, raw);
  pass.dispose();
  target.dispose();
  const at = (i: number): number => DataUtils.fromHalfFloat(raw[i]!);
  return GROUNDS.map(([, wide], i) => new Vector4(at(i * 4), at(i * 4 + 1), at(i * 4 + 2), 1 / wide));
};

/** A flat tile, plus a skirt hanging from its rim that hides hairline gaps to coarser neighbours. */
const tile = (): InstancedBufferGeometry => {
  const n = QUADS + 1;
  const at: number[] = [];
  const index: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) at.push(x, y, 0);
  for (let y = 0; y < QUADS; y++)
    for (let x = 0; x < QUADS; x++) {
      const a = y * n + x;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const rim: [number, number][] = [];
  for (let i = 0; i < QUADS; i++) rim.push([i, 0]);
  for (let i = 0; i < QUADS; i++) rim.push([QUADS, i]);
  for (let i = QUADS; i > 0; i--) rim.push([i, QUADS]);
  for (let i = QUADS; i > 0; i--) rim.push([0, i]);
  const first = at.length / 3;
  for (const [x, y] of rim) at.push(x, y, 1);
  rim.forEach(([x, y], i) => {
    const [x2, y2] = rim[(i + 1) % rim.length]!;
    const a = y * n + x;
    const b = y2 * n + x2;
    const c = first + i;
    const d = first + ((i + 1) % rim.length);
    index.push(a, b, c, b, d, c);
  });
  const g = new InstancedBufferGeometry();
  g.setAttribute('aGrid', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
};

/** Lowest and highest ground in every tile of every size, so tiles can be skipped when out of sight. */
const bounds = (t: Terrain): Map<number, Float32Array> => {
  const out = new Map<number, Float32Array>();
  let k = WORLD_SIZE / LEAF;
  const per = t.n / k;
  let level = new Float32Array(k * k * 2);
  for (let j = 0; j < k; j++)
    for (let i = 0; i < k; i++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let y = 0; y <= per; y += 2)
        for (let x = 0; x <= per; x += 2) {
          const h = t.heights[Math.min(t.n - 1, j * per + y) * t.n + Math.min(t.n - 1, i * per + x)]!;
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      level[(j * k + i) * 2] = lo - 4;
      level[(j * k + i) * 2 + 1] = hi + 4;
    }
  out.set(LEAF, level);
  for (let size = LEAF * 2; size <= WORLD_SIZE; size *= 2) {
    const half = k / 2;
    const next = new Float32Array(half * half * 2);
    for (let j = 0; j < half; j++)
      for (let i = 0; i < half; i++) {
        const c = [0, 1, k, k + 1].map((d) => (j * 2 * k + i * 2 + d) * 2);
        next[(j * half + i) * 2] = Math.min(...c.map((o) => level[o]!));
        next[(j * half + i) * 2 + 1] = Math.max(...c.map((o) => level[o + 1]!));
      }
    out.set(size, next);
    level = next;
    k = half;
  }
  return out;
};

export default defineView({
  id: 'land',
  order: 10,
  async create({ stage, assets }) {
    const { quality, land } = stage;
    const [colour, shape] = await Promise.all([
      assets.stack(
        stage.renderer,
        GROUNDS.map(([g]) => `ground/${g}-colour.avif`),
        quality.groundSize,
        true,
        quality.anisotropy,
      ),
      assets.stack(
        stage.renderer,
        GROUNDS.map(([g]) => `ground/${g}-shape.avif`),
        quality.groundSize,
        false,
        Math.max(1, quality.anisotropy / 2),
      ),
    ]);
    // Other parts of the picture tint themselves to match the ground, so these are shared.
    stage.uniforms.uGroundColour = { value: colour };
    stage.uniforms.uGroundShape = { value: shape };
    stage.uniforms.uGroundMean = { value: averages(stage.renderer, colour) };

    const nodes = new InstancedBufferAttribute(new Float32Array(MAX_TILES * 4), 4).setUsage(DynamicDrawUsage);
    const geometry = tile();
    geometry.setAttribute('aNode', nodes);
    const mesh = new Mesh(
      geometry,
      stage.material({
        name: 'ground',
        vertex: GROUND_VERTEX,
        fragment: GROUND_FRAGMENT,
        defines: {
          QUADS,
          REACH: quality.terrainReach.toFixed(2),
          SCAN: quality.groundSize.toFixed(1),
          STALKS: (quality.grassReach * 1.1).toFixed(1),
        },
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 100;
    stage.scene.add(mesh);

    const heights = bounds(land.terrain);
    const frustum = new Frustum();
    const matrix = new Matrix4();
    const box = new Box3();
    let count = 0;

    const visit = (x: number, z: number, size: number, eye: Vector3): void => {
      let lo = land.terrain.low;
      let hi = land.terrain.high;
      if (size <= WORLD_SIZE) {
        // Mirror the tile back into the map to look up its heights.
        const fold = (v: number): number => {
          const u = (((v + WORLD_SIZE / 2) % (2 * WORLD_SIZE)) + 2 * WORLD_SIZE) % (2 * WORLD_SIZE);
          return Math.floor((u < WORLD_SIZE ? u : 2 * WORLD_SIZE - u) / size);
        };
        const k = WORLD_SIZE / size;
        const o = (fold(z + size / 2) * k + fold(x + size / 2)) * 2;
        const level = heights.get(size)!;
        lo = level[o]!;
        hi = level[o + 1]!;
      }
      box.min.set(x, lo - size * 0.02, z);
      box.max.set(x + size, hi, z + size);
      if (!frustum.intersectsBox(box)) return;
      if (size > LEAF && box.distanceToPoint(eye) < (size / 2) * quality.terrainReach) {
        const h = size / 2;
        visit(x, z, h, eye);
        visit(x + h, z, h, eye);
        visit(x, z + h, h, eye);
        visit(x + h, z + h, h, eye);
      } else if (count < MAX_TILES) {
        // Half a cell over, so corners of the finest tiles sit exactly on the height samples.
        nodes.setXYZW(count++, x + land.terrain.cell / 2, z + land.terrain.cell / 2, size, 0);
      }
    };

    return {
      frame() {
        const cam = stage.camera;
        cam.updateMatrixWorld();
        frustum.setFromProjectionMatrix(
          matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
        );
        count = 0;
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 3; i++)
            visit(i * WORLD_SIZE - SPAN / 2, j * WORLD_SIZE - SPAN / 2, WORLD_SIZE, cam.position);
        nodes.clearUpdateRanges();
        nodes.addUpdateRange(0, count * 4);
        nodes.needsUpdate = true;
        geometry.instanceCount = count;
      },
    };
  },
});
