/** The telegraph line, as somebody would find it who walked along the road. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { diskAsset } from '../../tests/support/headless.ts';
import { endsOf, lineOf, LINE_NEAR, PIN_HEIGHT, sagOf, WIRES, type Line } from './line.ts';
import { WORLD_SIZE } from './layout.ts';
import { waterLevel } from './river.ts';
import { TREE_SHAPES, TREE_STRIDE, TREE_TILE, treesInTile } from './scatter.ts';
import type { Site } from './site.ts';
import { loadTerrain, type Terrain } from './terrain.ts';

let land: Terrain;
let line: Line;
const sites: Site[] = [];
beforeAll(async () => {
  land = await loadTerrain(diskAsset);
  const features = join(import.meta.dirname, '../features');
  for (const id of (await readdir(features)).sort())
    try {
      sites.push(JSON.parse(await readFile(join(features, id, 'site.json'), 'utf8')) as Site);
    } catch {
      // Most features are not places.
    }
  line = lineOf(land, sites);
});

/** Every so far along every wire that is up. */
const eachWire = (run: (x: number, y: number, z: number, what: string) => void, steps = 10): void => {
  for (const [i, s] of line.spans.entries())
    for (let k = 0; k < WIRES; k++) {
      if (!(s.up & (1 << k))) continue;
      const [a, b] = endsOf(line, s, k);
      for (let n = 0; n <= steps; n++) {
        const f = n / steps;
        const y = a.y + (b.y - a.y) * f - 4 * sagOf(s, k) * f * (1 - f);
        run(a.x + (b.x - a.x) * f, y, a.z + (b.z - a.z) * f, `span ${i} wire ${k}`);
      }
    }
};

describe('the telegraph', () => {
  it('runs the length of the valley and has seen a war', () => {
    expect(line.poles.length).toBeGreaterThan(180);
    expect(line.poles.length).toBeLessThan(340);
    const up = line.spans.filter((s) => s.up > 0).length / line.spans.length;
    expect(up).toBeGreaterThan(0.6);
    expect(up).toBeLessThan(0.95);
    const nearFront = line.spans.filter((s) => {
      const p = line.poles[s.from]!;
      return Math.hypot(p.x + 95, p.z - 38) < 300;
    });
    expect(nearFront.length).toBeGreaterThan(4);
    expect(nearFront.filter((s) => s.up > 0).length).toBeLessThan(nearFront.length / 2);
  });

  it('keeps its poles off the road, out of the water and out of the middle of any place', () => {
    for (const [i, p] of line.poles.entries()) {
      expect(land.way(p.x, p.z).road, `pole ${i} and the road`).toBeGreaterThan(LINE_NEAR - 0.5);
      expect(waterLevel(p.x, p.z, p.y), `pole ${i} in the river`).toBeUndefined();
      for (const s of sites)
        if (s.pad) expect(Math.hypot(p.x - s.x, p.z - s.z), `pole ${i} on a pad`).toBeGreaterThan(s.pad + 24);
    }
  });

  it('hangs high enough for a cart, and never through another wire or a tree', () => {
    eachWire((x, y, z, what) => {
      expect(y - land.height(x, z), what).toBeGreaterThan(3);
      expect(y - land.height(x, z), what).toBeLessThan(PIN_HEIGHT + 16);
    });
    for (const s of line.spans) {
      const [a0, b0] = endsOf(line, s, 0);
      const [a1, b1] = endsOf(line, s, WIRES - 1);
      // The two outermost stay on their own sides.
      const cross = (px: number, pz: number, qx: number, qz: number): number => px * qz - pz * qx;
      const dx = (b0.x + b1.x - a0.x - a1.x) / 2;
      const dz = (b0.z + b1.z - a0.z - a1.z) / 2;
      expect(
        Math.sign(cross(dx, dz, a1.x - a0.x, a1.z - a0.z)) *
          Math.sign(cross(dx, dz, b1.x - b0.x, b1.z - b0.z)),
      ).toBeGreaterThanOrEqual(0);
    }
    const at = (v: number): number => Math.floor((v + WORLD_SIZE / 2) / TREE_TILE);
    const tiles = new Map<string, Float32Array>();
    let touching = 0;
    let looked = 0;
    eachWire((x, y, z) => {
      const key = `${at(x)},${at(z)}`;
      let trees = tiles.get(key);
      if (!trees) tiles.set(key, (trees = treesInTile(land, at(x), at(z))));
      looked++;
      for (let o = 0; o < trees.length; o += TREE_STRIDE) {
        const shape = TREE_SHAPES[trees[o + 5]!]!;
        const up = (y - trees[o + 1]!) / (shape.height * trees[o + 3]!);
        if (up > 1 || shape.trunk === 0) continue;
        if (Math.hypot(trees[o]! - x, trees[o + 2]! - z) < shape.crown * trees[o + 3]! * (1 - up) * 0.8)
          touching++;
      }
    }, 6);
    // A twig here and there. Nobody has been round with a saw for four years.
    expect(touching / looked).toBeLessThan(0.004);
  });

  it('brings a branch into the places that had one', () => {
    for (const s of sites)
      if (s.line) {
        const near = line.poles.filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < 90);
        expect(near.length).toBeGreaterThanOrEqual(s.line.length);
      }
  });
});
