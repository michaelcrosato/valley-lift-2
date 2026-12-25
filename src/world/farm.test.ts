/** Walls, barns and hay, as somebody would find them who walked across the fields. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { diskAsset } from '../../tests/support/headless.ts';
import { eachNear, FARM_KINDS, FARM_STRIDE, farmOf, type Farm, type FarmKind } from './farm.ts';
import { WORLD_SIZE } from './layout.ts';
import { waterLevel } from './river.ts';
import { TREE_STRIDE, TREE_TILE, treesInTile } from './scatter.ts';
import type { Site } from './site.ts';
import { loadTerrain, type Terrain } from './terrain.ts';
import { ROAD_HALF } from './ways.ts';

interface Thing {
  readonly kind: FarmKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
  readonly scale: number;
  readonly slope: number;
}
const list = ({ things }: Farm): Thing[] =>
  Array.from({ length: things.length / FARM_STRIDE }, (_, i) => {
    const [x, y, z, kind, turn, scale, slope] = things.subarray(i * FARM_STRIDE, (i + 1) * FARM_STRIDE);
    return { kind: FARM_KINDS[kind!]!, x: x!, y: y!, z: z!, turn: turn!, scale: scale!, slope: slope! };
  });

let land: Terrain;
let farm: Farm;
let all: Thing[];
/** What grew out of the fields by itself, without anything a place has asked for. */
let wild: Thing[];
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
  farm = farmOf(land, sites);
  all = list(farm);
  wild = list(farmOf(land));
});

const is =
  (...kinds: FarmKind[]) =>
  (t: Thing): boolean =>
    kinds.includes(t.kind);

describe('what people have put on their land', () => {
  it('has a bit of everything, and not too much of anything', () => {
    const count = (kind: FarmKind): number => all.filter(is(kind)).length;
    for (const kind of FARM_KINDS.filter((k) => k !== 'wagon-lame'))
      expect(count(kind), kind).toBeGreaterThan(8);
    // The one that Sorrel would need today.
    expect(count('wagon-lame')).toBe(1);
    expect(count('barn')).toBeGreaterThan(30);
    expect(count('barn')).toBeLessThan(120);
    for (const kind of ['haycock', 'stook', 'wall', 'fence'] as const)
      expect(count(kind), kind).toBeGreaterThan(1200);
    expect(all.length).toBeLessThan(26_000);
    // A war has been through here, but most of it still stands.
    expect(count('fence-fallen')).toBeLessThan(count('fence') * 0.2);
  });

  it('leaves the road and the river alone', () => {
    for (const t of all) {
      const what = `${t.kind} at ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`;
      expect(land.way(t.x, t.z).road, what).toBeGreaterThan(ROAD_HALF + 0.5);
      // Not where the thing itself is: a boulder on the bank may have sunk in a little.
      expect(waterLevel(t.x, t.z, land.height(t.x, t.z)), what).toBeUndefined();
    }
  });

  it('leaves the open ground of a place alone, except for what the place has asked for', () => {
    for (const s of sites)
      if (s.level)
        for (const t of wild)
          expect(
            Math.hypot(t.x - s.x, t.z - s.z),
            `${t.kind} in the middle of ${s.x}, ${s.z}`,
          ).toBeGreaterThan(s.level.radius * 0.8);
  });

  it('builds walls and fences that meet end to end and follow the ground', () => {
    const key = (x: number, z: number): string => `${Math.round(x * 5)},${Math.round(z * 5)}`;
    const ends = new Map<string, number>();
    const pieces = all.filter(is('wall', 'wall-fallen', 'fence', 'fence-fallen', 'gate'));
    const endsOf = (t: Thing): { x: number; y: number; z: number }[] =>
      [-1.5, 1.5].map((d) => ({
        x: t.x + Math.cos(t.turn) * d * t.scale,
        y: t.y + t.slope * d * t.scale,
        z: t.z - Math.sin(t.turn) * d * t.scale,
      }));
    for (const t of pieces)
      for (const p of endsOf(t)) {
        ends.set(key(p.x, p.z), (ends.get(key(p.x, p.z)) ?? 0) + 1);
        if (t.kind !== 'gate') expect(Math.abs(p.y - land.height(p.x, p.z))).toBeLessThan(0.12);
      }
    let met = 0;
    for (const t of pieces)
      for (const p of endsOf(t)) {
        let n = 0;
        // The other end may have been rounded the other way.
        for (const i of [-0.1, 0, 0.1])
          for (const j of [-0.1, 0, 0.1]) n = Math.max(n, ends.get(key(p.x + i, p.z + j)) ?? 0);
        if (n > 1) met++;
      }
    expect(met / pieces.length / 2).toBeGreaterThan(0.85);
  });

  it('puts buildings on level ground, with no tree through the roof', () => {
    const at = (v: number): number => Math.floor((v + WORLD_SIZE / 2) / TREE_TILE);
    for (const t of all.filter(is('barn', 'shelter', 'ruin'))) {
      const what = `${t.kind} at ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`;
      const under = [0, 1, 2, 3, 4, 5, 6, 7].map((a) =>
        land.height(t.x + Math.cos((a * Math.PI) / 4) * 3.5, t.z + Math.sin((a * Math.PI) / 4) * 3.5),
      );
      expect(Math.max(...under) - Math.min(...under), what).toBeLessThan(1);
      for (let j = at(t.z - 5); j <= at(t.z + 5); j++)
        for (let i = at(t.x - 5); i <= at(t.x + 5); i++) {
          const trees = treesInTile(land, i, j);
          for (let o = 0; o < trees.length; o += TREE_STRIDE)
            expect(Math.hypot(trees[o]! - t.x, trees[o + 2]! - t.z), what).toBeGreaterThan(4);
        }
    }
  });

  it('finds what is near a spot, and leaves nothing out', () => {
    for (const b of all.filter(is('barn')).slice(0, 12)) {
      const near = new Set<string>();
      eachNear(farm, b.x, b.z, 40, (n, o) => near.add(`${n[o]},${n[o + 2]}`));
      for (const t of all)
        if (Math.hypot(t.x - b.x, t.z - b.z) < 40) expect(near.has(`${t.x},${t.z}`)).toBe(true);
    }
  });

  it('is the same every time', async () => {
    const again = farmOf(await loadTerrain(diskAsset), sites);
    expect(again.things).toEqual(farm.things);
  });
});
