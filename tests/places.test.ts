/** The land fits the places that stand on it. If one of these fails, run "npm run assets -- terrain". */
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROAD, WORLD_SIZE } from '#world/layout.ts';
import { deckAt, samplePath } from '#world/path.ts';
import { fromSite, toSite, type Site } from '#world/site.ts';
import { TREE_STRIDE, TREE_TILE, treesInTile } from '#world/scatter.ts';
import { BARE, loadTerrain, type Terrain } from '#world/terrain.ts';
import { ROAD_HALF } from '#world/ways.ts';
import { paintYard, YARD } from '#world/yard.ts';
import { diskAsset } from './support/headless.ts';

const root = join(import.meta.dirname, '..');
const sites = globSync('src/features/*/site.json', { cwd: root }).map((file): [string, Site] => [
  file.split(/[\\/]/).at(-2)!,
  JSON.parse(readFileSync(join(root, file), 'utf8')) as Site,
]);

let land: Terrain;
beforeAll(async () => {
  land = await loadTerrain(diskAsset);
});

/** Every tree within `reach` metres of a spot. */
const trees = (x: number, z: number, reach: number): { x: number; z: number }[] => {
  const out: { x: number; z: number }[] = [];
  const at = (v: number): number => Math.floor((v + WORLD_SIZE / 2) / TREE_TILE);
  for (let j = at(z - reach); j <= at(z + reach); j++)
    for (let i = at(x - reach); i <= at(x + reach); i++) {
      const t = treesInTile(land, i, j);
      for (let o = 0; o < t.length; o += TREE_STRIDE)
        if (Math.hypot(t[o]! - x, t[o + 1 + 1]! - z) < reach) out.push({ x: t[o]!, z: t[o + 2]! });
    }
  return out;
};

describe.each(sites)('%s', (_, site) => {
  it('stands inside the valley, and has nothing misspelt in its site.json', () => {
    expect(Math.max(Math.abs(site.x), Math.abs(site.z))).toBeLessThan(WORLD_SIZE / 2 - 200);
    // Painting refuses a mark it does not know.
    expect(paintYard(site, 64)).toHaveLength(64 * 64 * 4);
    for (const m of site.marks ?? [])
      for (const p of m.points) expect(Math.hypot(p[0]!, p[1]!), m.what).toBeLessThan(YARD / 2);
    for (const r of site.roads ?? []) expect(['road', 'track']).toContain(r.what);
  });

  if (site.level)
    it('has level, open ground around its pad', () => {
      const { ground, radius } = site.level!;
      const pad = site.pad ?? 9;
      for (let a = 0; a < 12; a++)
        for (const r of [0, pad, pad * 2]) {
          const x = site.x + Math.cos((a * Math.PI) / 6) * r;
          const z = site.z + Math.sin((a * Math.PI) / 6) * r;
          expect(Math.abs(land.height(x, z) - ground)).toBeLessThan(0.35);
        }
      expect(trees(site.x, site.z, radius * 0.8)).toEqual([]);
    });

  if (site.clear)
    it('keeps its strips free of trees', () => {
      for (const strip of site.clear!) {
        const middle = fromSite(site, strip.x, strip.z);
        const inside = trees(middle.x, middle.z, Math.hypot(strip.wide, strip.long)).filter((t) => {
          const p = toSite({ ...middle, heading: site.heading + (strip.turn * Math.PI) / 180 }, t.x, t.z);
          return Math.abs(p.x) < strip.wide && Math.abs(p.z) < strip.long;
        });
        expect(inside).toEqual([]);
      }
    });

  if (site.marks)
    it('shows the same worn earth in the coarse map as up close', () => {
      const n = 128;
      const yard = paintYard(site, n);
      let fine = 0;
      let coarse = 0;
      for (let j = 8; j < n - 8; j++)
        for (let i = 8; i < n - 8; i++) {
          fine += yard[(j * n + i) * 4]! / 255;
          coarse += land.mask(
            BARE,
            site.x + ((i + 0.5) / n - 0.5) * YARD,
            site.z + ((j + 0.5) / n - 0.5) * YARD,
          );
        }
      expect(coarse).toBeGreaterThan(fine * 0.7);
      // Tracks add some of their own.
      expect(coarse).toBeLessThan(fine * 1.8 + 200);
    });
});

describe('the valley road', () => {
  it('is where the map of distances says it is, with no tree on it', () => {
    const line = samplePath(
      ROAD.points.map(([x, z]) => ({ x: x!, z: z! })),
      40,
    );
    let found = 0;
    for (const [k, p] of line.entries()) {
      const q = line[k + 1];
      // It runs on past the edge of the map.
      if (!q || Math.max(Math.abs(p.x), Math.abs(p.z)) > WORLD_SIZE / 2 - 30) continue;
      const l = Math.hypot(q.x - p.x, q.z - p.z);
      const off = land.way(p.x, p.z).road;
      const deck = deckAt(ROAD.points, p.t);
      if (deck !== undefined) {
        // The bridge carries it over the gorge and leaves the land alone.
        expect(land.height(p.x, p.z)).toBeLessThan(deck + 0.1);
        continue;
      }
      found++;
      expect(off).toBeLessThan(1.2);
      expect(land.way(p.x - ((q.z - p.z) / l) * 6, p.z + ((q.x - p.x) / l) * 6).road).toBeCloseTo(6, -0.5);
      expect(trees(p.x, p.z, ROAD_HALF)).toEqual([]);
    }
    expect(found).toBeGreaterThan(line.length * 0.85);
  });

  it('comes to the bridge level with its deck, and never too steep for a cart', () => {
    const line = samplePath(
      ROAD.points.map(([x, z]) => ({ x: x!, z: z! })),
      4,
    ).filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < WORLD_SIZE / 2 - 60);
    const deck = line.map((p) => deckAt(ROAD.points, p.t));
    const high = line.map((p, i) => deck[i] ?? land.height(p.x, p.z));
    let ends = 0;
    for (let i = 1; i < line.length; i++) {
      if ((deck[i] === undefined) === (deck[i - 1] === undefined)) continue;
      ends++;
      // The stone of the bridge reaches a few metres inland.
      const ashore = deck[i] === undefined ? i + 1 : i - 2;
      const on = deck[i] ?? deck[i - 1]!;
      expect(Math.abs(high[ashore]! - on), `at ${line[i]!.x}, ${line[i]!.z}`).toBeLessThan(0.3);
    }
    expect(ends).toBe(2);
    const STEPS = 6;
    for (let i = STEPS; i < line.length; i++) {
      const climb = Math.abs(high[i]! - high[i - STEPS]!) / (line[i]!.s - line[i - STEPS]!.s);
      expect(climb, `at ${line[i]!.x}, ${line[i]!.z}`).toBeLessThan(0.17);
    }
  });
});
