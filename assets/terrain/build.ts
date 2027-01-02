/**
 * Makes the valley: a height map and the masks that say what grows and lies where.
 *
 *   node assets/terrain/build.ts [--preview <folder>]
 *
 * Mountains rise, the Curlew and its side streams cut into them, loose ground slides, rain washes gullies. Then people
 * arrive: level ground for every place with a site.json, a road, tracks, shell holes.
 */
import { globSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { clamp01, fbm2, lerp, noise2, Rng, smoothstep } from '#kernel/index.ts';
import { FRONT_LINE, HEIGHT_CELL, HEIGHT_GRID, RIVER, ROAD, WORLD_SIZE } from '#world/layout.ts';
import { packGrid } from '#world/pack.ts';
import { alongPath, deckAt, samplePath } from '#world/path.ts';
import { plotAt, WOODLOT } from '#world/plots.ts';
import { fromSite, toSite, type Road, type Site } from '#world/site.ts';
import { ANY, beside, packWay, ROADS, TRACKS, WAY_STEPS, WAYS } from '#world/ways.ts';
import { paintYard, YARD } from '#world/yard.ts';
import { Drainage, rain, slump } from './erosion.ts';
import { blur, downsample2, fillTrenches, makeGrid, upsample2, type Grid } from './grid.ts';
import { nearestOnPath } from './path.ts';

const OUT = join(import.meta.dirname, '../built/terrain');
const previewAt = process.argv.indexOf('--preview');
const previewDir = previewAt > 0 ? process.argv[previewAt + 1] : undefined;
const started = performance.now();
const say = (what: string): void =>
  console.log(`${((performance.now() - started) / 1000).toFixed(1)}s ${what}`);

const root = join(import.meta.dirname, '../..');
const places = globSync('src/features/*/site.json', { cwd: root })
  .sort()
  .map((file) => JSON.parse(readFileSync(join(root, file), 'utf8')) as Site);
/** Places that had ground made level for them. */
const sites = places.flatMap((s) => (s.level ? [{ x: s.x, z: s.z, ...s.level }] : []));

const HALF = WORLD_SIZE / 2;
const riverLine = samplePath(RIVER, 6);
const levels = RIVER.map((p) => p.level);
const halves = RIVER.map((p) => p.half);
const floors = RIVER.map((p) => p.floor);

const pos = (i: number, n: number): { x: number; z: number } => {
  const cell = WORLD_SIZE / n;
  return { x: ((i % n) + 0.5) * cell - HALF, z: (((i / n) | 0) + 0.5) * cell - HALF };
};

/** How the river bends at each of its samples: radians for each metre, to the right of whoever goes down it. */
const bends = (() => {
  const way = (i: number): number => {
    const a = riverLine[Math.max(0, i - 1)]!;
    const b = riverLine[Math.min(riverLine.length - 1, i + 1)]!;
    return Math.atan2(b.x - a.x, a.z - b.z);
  };
  const SPAN = 7;
  return riverLine.map((_, i) => {
    const [a, b] = [Math.max(0, i - SPAN), Math.min(riverLine.length - 1, i + SPAN)];
    const turned = way(b) - way(a);
    return (turned - 2 * Math.PI * Math.round(turned / (2 * Math.PI))) / (riverLine[b]!.s - riverLine[a]!.s);
  });
})();

// ---- 1. Mountains rise, rivers cut. Coarse first, then twice as fine.

/** `inner` is how sharply it bends: more than nothing on the inside of the bend, and less than nothing outside. */
const river = (n: number) => {
  const cell = WORLD_SIZE / n;
  const near = nearestOnPath(riverLine, n, cell);
  const outlet = new Uint8Array(n * n);
  const level = makeGrid(n);
  const floor = makeGrid(n);
  const half = makeGrid(n);
  const inner = makeGrid(n);
  for (let i = 0; i < n * n; i++) {
    const at = near.index[i]!;
    const t = riverLine[at]!.t;
    level[i] = alongPath(levels, t);
    floor[i] = alongPath(floors, t);
    half[i] = alongPath(halves, t);
    outlet[i] = near.distance[i]! < Math.max(cell, half[i]!) ? 1 : 0;
    const { x, z } = pos(i, n);
    inner[i] = bends[at]! * Math.sign(beside(riverLine, at, x, z).off);
  }
  return { distance: near.distance, outlet, level, floor, half, inner };
};

/** How fast the ground rises, and how hard the rock is. */
const geology = (n: number, r: ReturnType<typeof river>): { uplift: Grid; hard: Grid } => {
  const uplift = makeGrid(n);
  const hard = makeGrid(n);
  for (let i = 0; i < n * n; i++) {
    const { x, z } = pos(i, n);
    const wobble = fbm2(x / 900, z / 900, 4, 11) * 420;
    const away = Math.max(0, r.distance[i]! - r.floor[i]! + wobble);
    const foothills = smoothstep(0, 1100, away) * 0.2;
    // The high ground: a wall along the south and west, a higher one along the north and east.
    const range = smoothstep(1000, 3300, away);
    const peaks = 0.46 + 0.42 * fbm2(x / 1500, z / 1500, 3, 5);
    // A spur of hard rock crosses the valley between the camp and Sorrel. The river had to saw through it.
    const spur =
      Math.exp(-(((x * 0.55 + z * 0.83 + 40) / 560) ** 2)) * Math.exp(-((r.distance[i]! / 1900) ** 2));
    uplift[i] = 0.015 + foothills + range * peaks + spur * 0.17 * smoothstep(20, 300, away + 90);
    hard[i] = clamp01(0.22 + 0.85 * fbm2(x / 520, z / 520, 6, 21, 0.62) + spur * 0.4 + range * 0.1);
  }
  return { uplift, hard };
};

let n = 512;
let r = river(n);
let g = geology(n, r);
let h = makeGrid(n);
for (let i = 0; i < n * n; i++) {
  const { x, z } = pos(i, n);
  h[i] = r.level[i]! + 2 + smoothstep(0, 1500, r.distance[i]!) * 60 * (1 + fbm2(x / 700, z / 700, 5, 3));
  if (r.outlet[i]) h[i] = r.level[i]!;
}
{
  const d = new Drainage(n, WORLD_SIZE / n);
  for (let k = 0; k < 130; k++) {
    d.route(h, r.outlet);
    d.cut(h, g.uplift, g.hard, 0.0092, 9, r.outlet);
    if (k % 3 === 0) slump(h, n, WORLD_SIZE / n, g.hard, 1, 0.52, 1.05);
  }
}
say('mountains');

h = upsample2(h, n);
n = 1024;
r = river(n);
g = geology(n, r);
const areaHi = new Float32Array(n * n);
{
  const cell = WORLD_SIZE / n;
  for (let i = 0; i < n * n; i++) {
    const { x, z } = pos(i, n);
    // Roughness at every size between a hill and a boulder, for the streams to work on.
    const rough =
      0.5 * Math.abs(fbm2(x / 230, z / 230, 5, 31, 0.56)) + 0.5 * fbm2(x / 120, z / 120, 4, 32, 0.56);
    h[i]! += rough * 44 * smoothstep(0, 520, r.distance[i]! - r.floor[i]! * 0.7) * (0.55 + 0.9 * g.hard[i]!);
    if (r.outlet[i]) h[i] = r.level[i]!;
  }
  const d = new Drainage(n, cell);
  for (let k = 0; k < 16; k++) {
    d.route(h, r.outlet);
    d.cut(h, g.uplift, g.hard, 0.0092, 7, r.outlet);
    slump(h, n, cell, g.hard, 1, 0.56, 1.3);
  }
  d.route(h, r.outlet);
  areaHi.set(d.area);
  // Streams come out one cell wide and as deep as they like. Real ones fill their own trench with gravel.
  const filled = blur(fillTrenches(h, n, 4), n, 1);
  for (let i = 0; i < n * n; i++) if (!r.outlet[i]) h[i] = Math.max(h[i]!, filled[i]! - 0.6);
}
say('side valleys');

// ---- 2. The valley floor, laid down by floods. Low terraces, old channels.

const cap = makeGrid(n);
for (let i = 0; i < n * n; i++) {
  const { x, z } = pos(i, n);
  const dist = r.distance[i]!;
  const wobble = 1 + 0.55 * fbm2(x / 260, z / 260, 3, 41);
  const width = r.floor[i]! * wobble;
  // In a gorge the floor ends at a wall. In the open it eases into the hills.
  const gorge = 1 - smoothstep(70, 130, r.floor[i]!);
  const inside = 1 - smoothstep(width * lerp(0.55, 0.8, gorge), width * lerp(1.35, 1.2, gorge), dist);
  const terrace = smoothstep(60, 150, dist + fbm2(x / 170, z / 170, 3, 42) * 70) * 3.4;
  const terrace2 = smoothstep(250, 420, dist + fbm2(x / 220, z / 220, 3, 43) * 130) * 5.5;
  const swale = Math.abs(noise2(x / 210 + 3.1, z / 210, 44)) * 1.7 + fbm2(x / 45, z / 45, 3, 45) * 0.5;
  const flat = r.level[i]! + 1.5 + (terrace + terrace2) * smoothstep(80, 300, r.floor[i]!) + swale;
  h[i] = lerp(h[i]!, Math.min(h[i]!, flat) * 0.25 + flat * 0.75, inside);
  // Rain washes more off the cliffs than the river would leave lying in a gorge. Remember how high it may pile up.
  cap[i] =
    flat +
    0.8 +
    smoothstep(width * 0.6, width * 0.95, dist) * 5 +
    Math.max(0, dist - width * 0.9) * 3.5 +
    (1 - gorge) * 900;
}
const carryAway = (limit: Grid): void => {
  for (let i = 0; i < n * n; i++) if (h[i]! > limit[i]!) h[i] = lerp(h[i]!, limit[i]!, 0.93);
};

const settledCoarse = makeGrid(n);
rain(h, n, WORLD_SIZE / n, g.hard, { drops: 900_000, seed: 71, strength: 1, settled: settledCoarse });
carryAway(cap);
say('gullies');

// ---- 3. Full detail.

h = upsample2(h, n);
const settled = upsample2(settledCoarse, n);
const area = upsample2(areaHi, n);
const capFine = upsample2(cap, n);
n = HEIGHT_GRID;
const hard = upsample2(g.hard, n / 2);
const R = river(n);
for (let i = 0; i < n * n; i++) {
  const { x, z } = pos(i, n);
  const off = smoothstep(0.4, 1.3, (R.distance[i]! - 30) / R.floor[i]!);
  // Beds of rock show as steps where the ground is steep and hard.
  const bed = h[i]! / 17 + fbm2(x / 330, z / 330, 3, 51) * 2.2;
  const step = (smoothstep(0.25, 0.75, bed - Math.floor(bed)) - (bed - Math.floor(bed))) * 9;
  const ix = i % n;
  const iy = (i / n) | 0;
  const slope =
    ix > 1 && iy > 1 && ix < n - 2 && iy < n - 2
      ? Math.hypot(h[i + 2]! - h[i - 2]!, h[i + 2 * n]! - h[i - 2 * n]!) / (4 * HEIGHT_CELL)
      : 0;
  h[i]! +=
    off * (step * clamp01(hard[i]! * 1.7 - 0.45) * smoothstep(0.45, 1.1, slope)) +
    off * fbm2(x / 30, z / 30, 4, 52, 0.58) * (0.9 + 5.2 * smoothstep(0.35, 1.0, slope) * (0.4 + hard[i]!));
}
rain(h, n, HEIGHT_CELL, hard, { drops: 1_700_000, seed: 72, strength: 0.75, settled });
carryAway(capFine);
slump(h, n, HEIGHT_CELL, hard, 3, 0.66, 2.3);
say('detail');

// ---- 4. The river bed and its banks.

for (let i = 0; i < n * n; i++) {
  const { x, z } = pos(i, n);
  const d = R.distance[i]!;
  const half = R.half[i]!;
  const edge = half * (1 + 0.32 * fbm2(x / 70, z / 70, 3, 61));
  const calm = smoothstep(40, 200, R.floor[i]!);
  if (d < edge + 90) {
    const level = R.level[i]!;
    const across = clamp01(d / edge);
    const bed =
      level -
      0.35 -
      (1 - across * across) * lerp(1.7, 2.6, calm) +
      fbm2(x / 9, z / 9, 2, 62) * lerp(0.9, 0.25, calm);
    const bank = level + (d - edge) * lerp(0.14, 0.055, calm) + 0.25 + Math.max(0, d - edge - 24) * 0.05;
    const under = 1 - smoothstep(edge - 2, edge + 3, d);
    // Outside the water: never below the bank line, so the river stays in its bed.
    const beside = 1 - smoothstep(edge + 8, edge + 90, d);
    h[i] = lerp(Math.max(h[i]!, lerp(h[i]!, bank, beside * 0.85)), bed, under);
    if (d > edge) h[i] = Math.max(h[i]!, level + 0.12 + (d - edge) * 0.02);
    // On the inside of a bend the water is slow, and lays down the stones that it has taken from the outside.
    const lies =
      smoothstep(0.0009, 0.0036, R.inner[i]!) *
      smoothstep(130, 240, R.floor[i]!) *
      (0.75 + 0.45 * fbm2(x / 55, z / 55, 2, 68));
    if (lies > 0.02) {
      const out = d - edge;
      const wide = 27 * lies;
      const stones = level + 0.05 + out * (out > 0 ? 0.042 : 0.1) + fbm2(x / 13, z / 13, 2, 69) * 0.16;
      if (out < 0) h[i] = Math.max(h[i]!, lerp(h[i]!, stones, Math.min(1, lies * 1.6)));
      else h[i] = lerp(Math.min(h[i]!, stones), h[i]!, smoothstep(wide * 0.8, wide * 0.8 + 11, out));
    }
  } else {
    h[i] = Math.max(h[i]!, R.level[i]! + 0.8);
  }
}
say('river');

// ---- 5. People: level ground, a road, a track, war.

const worn = makeGrid(n);
for (let i = 0; i < n * n; i++) {
  const { x, z } = pos(i, n);
  for (const s of sites) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d > s.radius + s.blend) continue;
    const wobble = 1 + 0.18 * fbm2(x / 60, z / 60, 2, 63);
    // Nobody has filled in a river to build a village beside it.
    const bank = smoothstep(R.half[i]! + 7, R.half[i]! + 62, R.distance[i]!);
    const k = bank * (1 - smoothstep(s.radius * wobble, (s.radius + s.blend) * wobble, d));
    h[i] = lerp(h[i]!, s.ground + fbm2(x / 34, z / 34, 2, 64) * 0.22 * smoothstep(12, 40, d), k);
  }
}

/** What feet, wheels and shovels did around each place, a cell at a time. Up close the game paints it finer. */
const strewn = makeGrid(n);
for (const s of places) {
  const fine = YARD / 256;
  const yard = paintYard(s, 256);
  const per = HEIGHT_CELL / fine;
  const at = (v: number): number => Math.floor((v + HALF) / HEIGHT_CELL);
  for (let j = at(s.z - YARD / 2) + 1; j < at(s.z + YARD / 2); j++)
    for (let i = at(s.x - YARD / 2) + 1; i < at(s.x + YARD / 2); i++) {
      const x = (i * HEIGHT_CELL - HALF - (s.x - YARD / 2)) / fine;
      const z = (j * HEIGHT_CELL - HALF - (s.z - YARD / 2)) / fine;
      let bare = 0;
      let stones = 0;
      for (let b = 0; b < per; b++)
        for (let a = 0; a < per; a++) {
          const o = (Math.floor(z + b) * 256 + Math.floor(x + a)) * 4;
          bare += yard[o]! / 255;
          stones += yard[o + 1]! / 255;
        }
      const o = j * n + i;
      worn[o] = Math.max(worn[o]!, bare / per ** 2);
      strewn[o] = Math.max(strewn[o]!, stones / per ** 2);
    }
}

const m = n / 2;
/** For every cell and every map: how far the nearest road is, minus on its left. The last says there is one at all. */
const beyond = new Float32Array(m * m * WAYS);
for (let i = 0; i < beyond.length; i++) beyond[i] = i % WAYS === ANY ? 0 : 1e9;
/** Every line laid so far, by the map it is in. */
const laid: { channel: number; line: readonly { x: number; z: number }[] }[] = [];

/** Where the bed of a road is already. A track that comes to it leaves it as it is. */
const bed = makeGrid(n);

const layRoad = ({ what, points, width, shoulder }: Road): void => {
  const line = samplePath(
    points.map(([x, z]) => ({ x: x!, z: z! })),
    3,
  );
  const near = nearestOnPath(line, n, HEIGHT_CELL);
  const cellAt = (x: number, z: number): number => {
    const at = (v: number): number =>
      Math.min(n - 1, Math.max(0, Math.round((v + HALF) / HEIGHT_CELL - 0.5)));
    return at(z) * n + at(x);
  };
  // Where it would cross the river it simply stops being there.
  const dryCell = (i: number): number => smoothstep(R.half[i]! + 9, R.half[i]! + 26, R.distance[i]!);
  const dryAt = (x: number, z: number): number => dryCell(cellAt(x, z));
  const last = line.length - 1;
  /** The height of the bridge it runs over, where it does. */
  const deck = line.map((p) => deckAt(points, p.t));
  /** Metres along the road to the nearest end of a bridge, and how high that is. */
  const rim = line.map(() => ({ far: Infinity, height: 0 }));
  const look = (i: number, from: number): void => {
    const step = Math.abs(line[i]!.s - line[from]!.s);
    const height = deck[i] ?? deck[from];
    const ends = (deck[i] === undefined) !== (deck[from] === undefined);
    const best = ends ? { far: step / 2, height: height! } : { ...rim[from]!, far: rim[from]!.far + step };
    if (best.far < rim[i]!.far) rim[i] = best;
  };
  for (let i = 1; i <= last; i++) look(i, i - 1);
  for (let i = last - 1; i >= 0; i--) look(i, i + 1);

  // A road takes the easy way: smooth its height along its length.
  let profile = line.map((p, i) => deck[i] ?? h[cellAt(p.x, p.z)]!);
  const ease = (rounds: number): void => {
    for (let k = 0; k < rounds; k++)
      profile = profile.map(
        (v, i) => deck[i] ?? (profile[Math.max(0, i - 2)]! + v * 2 + profile[Math.min(last, i + 2)]!) / 4,
      );
  };
  ease(60);
  // Where that is still too steep for a cart it goes halfway through the hill, and the rest is piled into the dip.
  const steepest = what === 'road' ? 0.09 : 0.15;
  const cut = profile.slice();
  const fill = profile.slice();
  const follow = (i: number, from: number): void => {
    const most = Math.abs(line[i]!.s - line[from]!.s) * steepest;
    cut[i] = Math.min(cut[i]!, cut[from]! + most);
    fill[i] = Math.max(fill[i]!, fill[from]! - most);
  };
  for (let i = 1; i <= last; i++) follow(i, i - 1);
  for (let i = last - 1; i >= 0; i--) follow(i, i + 1);
  profile = profile.map((_, i) => (cut[i]! + fill[i]!) / 2);
  // It comes to a bridge at the height of the bridge. Whatever rock is in the way there goes.
  profile = profile.map((v, i) => {
    const { far, height } = rim[i]!;
    const free = far ** 2 * 0.0009;
    return far > 400 ? v : Math.min(height + free, Math.max(height - free, v));
  });
  ease(8);

  /** 0 in a field, 1 along the wall of a gorge. */
  let steep = line.map((p, i) => {
    const a = line[Math.max(0, i - 2)]!;
    const b = line[Math.min(last, i + 2)]!;
    const k = 14 / (Math.hypot(b.x - a.x, b.z - a.z) || 1);
    const x = (a.z - b.z) * k;
    const z = (b.x - a.x) * k;
    const rise = h[cellAt(p.x + x, p.z + z)]! - h[cellAt(p.x - x, p.z - z)]!;
    return smoothstep(0.25, 0.7, Math.abs(rise) / 28);
  });
  for (let k = 0; k < 12; k++)
    steep = steep.map((v, i) => (steep[Math.max(0, i - 1)]! + v * 2 + steep[Math.min(last, i + 1)]!) / 4);

  for (let i = 0; i < n * n; i++) {
    const d = near.distance[i]!;
    if (d > width + shoulder) continue;
    const at = near.index[i]!;
    if (deck[at] !== undefined) continue;
    const k = steep[at]!;
    const flat = lerp(width, Math.min(width, 4.4), k);
    const on = (1 - smoothstep(flat, flat + lerp(shoulder, Math.min(shoulder, 9), k), d)) * (1 - bed[i]!);
    const dry = dryCell(i);
    const { x, z } = pos(i, n);
    // Blasted rock is rough.
    const rough = fbm2(x / 9, z / 9, 3, 67) * 7 * on * (1 - on) * k;
    h[i] = lerp(h[i]!, profile[at]! + rough, on * dry);
    // Says where there is a road at all. The map of distances says exactly where in it.
    worn[i] = Math.max(worn[i]!, (1 - smoothstep(flat * 0.8, flat + 2.5, d)) * 0.26 * dry);
  }

  for (let i = 0; i < n * n; i++) {
    const at = near.index[i]!;
    if (deck[at] === undefined)
      bed[i] = Math.max(bed[i]!, 1 - smoothstep(width, width + 5, near.distance[i]!));
  }

  // Tracks that run close to each other go into different maps.
  const close = (c: number): boolean =>
    laid.some(
      (l) => l.channel === c && l.line.some((p) => line.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 70)),
    );
  const channel = what === 'road' ? ROADS : TRACKS.find((c) => !close(c));
  if (channel === undefined || (channel === ROADS && close(ROADS)))
    throw new Error(`Too many ${what}s come together near ${points[0]!.join(', ')}. See src/world/ways.ts.`);
  laid.push({ channel, line });
  const by = nearestOnPath(line, m, WORLD_SIZE / m);
  for (let i = 0; i < m * m; i++) {
    const { x, z } = pos(i, m);
    const { off, past } = beside(line, by.index[i]!, x, z);
    const o = i * WAYS;
    if (Math.abs(off) < Math.abs(beyond[o + channel]!)) beyond[o + channel] = off;
    // The land that comes up to meet a bridge is road already.
    const there = deck[by.index[i]!] === undefined || rim[by.index[i]!]!.far < 8;
    if (!past && Math.abs(off) < 14 && dryAt(x, z) > 0.5 && there) beyond[o + ANY] = 1;
  }
};
layRoad(ROAD);
for (const s of places) for (const road of s.roads ?? []) layRoad(road);

// Where carts go down to the water, somebody has cut a slope into the bank.
for (const s of places)
  for (const { points, wide } of s.slips ?? []) {
    const [top, foot] = points.map(([x, z]) => fromSite(s, x!, z!));
    const long = Math.hypot(foot!.x - top!.x, foot!.z - top!.z);
    const cell = (p: { x: number; z: number }): number => {
      const at = (v: number): number => Math.floor((v + HALF) / HEIGHT_CELL);
      return at(p.z) * n + at(p.x);
    };
    const from = h[cell(top!)]!;
    const to = R.level[cell(foot!)]! - 0.25;
    for (let i = 0; i < n * n; i++) {
      const p = pos(i, n);
      const [dx, dz] = [p.x - top!.x, p.z - top!.z];
      const along = (dx * (foot!.x - top!.x) + dz * (foot!.z - top!.z)) / long;
      const aside = Math.abs(dx * (foot!.z - top!.z) - dz * (foot!.x - top!.x)) / long;
      if (along < 0 || along > long + 9 || aside > wide + 7) continue;
      const on = (1 - smoothstep(wide, wide + 7, aside)) * smoothstep(0, 4, along);
      // Under water it goes on a little way, for whatever comes to rest there.
      const slope = along < long ? lerp(from, to, along / long) : to - (along - long) * 0.14;
      const was = h[i]!;
      h[i] = lerp(was, Math.min(was, slope), on);
      // They have thrown stones on it, or the first cart would have stayed down there.
      const aims = 1 - smoothstep(wide - 1, wide + 2, aside);
      strewn[i] = Math.max(strewn[i]!, aims * smoothstep(0, 12, along) * 0.85);
      worn[i] = Math.max(worn[i]!, aims * 0.5);
    }
  }

const ways = Uint8Array.from(beyond, (v, i) => (i % WAYS === ANY ? v * 255 : packWay(v)));

const rng = new Rng(1971);
const craters: { x: number; z: number; r: number }[] = [];
for (let k = 0; k < 130; k++) {
  const t = rng.next();
  const x = lerp(FRONT_LINE.x0, FRONT_LINE.x1, t) + rng.range(-1, 1) ** 3 * 520;
  const z = lerp(FRONT_LINE.z0, FRONT_LINE.z1, t) + rng.range(-1, 1) ** 3 * 520;
  if (sites.some((s) => Math.hypot(x - s.x, z - s.z) < s.radius + 40)) continue;
  craters.push({ x, z, r: rng.range(3.2, 8.5) });
}
for (const c of craters) {
  const reach = Math.ceil((c.r * 2.4) / HEIGHT_CELL);
  const cx = Math.floor((c.x + HALF) / HEIGHT_CELL);
  const cz = Math.floor((c.z + HALF) / HEIGHT_CELL);
  for (let y = cz - reach; y <= cz + reach; y++)
    for (let x = cx - reach; x <= cx + reach; x++) {
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const i = y * n + x;
      if (R.distance[i]! < R.half[i]! + 8) continue;
      const p = pos(i, n);
      const q = Math.hypot(p.x - c.x, p.z - c.z) / c.r;
      const bowl = q < 1 ? (q * q - 1) * c.r * 0.34 : 0;
      const lip = Math.exp(-(((q - 1.12) / 0.3) ** 2)) * c.r * 0.09;
      h[i]! += bowl + lip;
      worn[i] = Math.max(worn[i]!, (1 - smoothstep(0.7, 2.1, q + 0.4 * noise2(p.x / 3, p.z / 3, 66))) * 0.9);
    }
}
say('people');

// A drop of rain can dig one lone pit, or pile up one lone spike. Nothing in nature is one cell wide.
{
  const before = h.slice();
  for (let y = 1; y < n - 1; y++)
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x;
      let lo = Infinity;
      let hi = -Infinity;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const v = before[i + dy * n + dx]!;
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      h[i] = Math.min(hi, Math.max(lo, before[i]!));
    }
}

// ---- 6. What lies where.

let low = Infinity;
let high = -Infinity;
for (const v of h) {
  if (v < low) low = v;
  if (v > high) high = v;
}
const hm = downsample2(h, n);
const wm = downsample2(worn, n);
const gm = downsample2(strewn, n);
const sm = downsample2(settled, n);
const am = blur(downsample2(area, n), m, 1);
const Rm = river(m);
const cellM = WORLD_SIZE / m;
const broad = blur(hm, m, 6);
const wide = blur(hm, m, 22);

/** How much of the sky each place can see, from 8 directions. */
const open = makeGrid(m);
{
  const dirs = Array.from(
    { length: 12 },
    (_, k) => [Math.cos((k / 12) * 6.2832), Math.sin((k / 12) * 6.2832)] as const,
  );
  const steps = [1, 2, 3.5, 6, 10, 17, 28, 46];
  for (let y = 0; y < m; y++)
    for (let x = 0; x < m; x++) {
      const at = hm[y * m + x]!;
      let sum = 0;
      for (const [dx, dy] of dirs) {
        let tan = 0;
        for (const s of steps) {
          const xx = Math.round(x + dx * s);
          const yy = Math.round(y + dy * s);
          if (xx < 0 || yy < 0 || xx >= m || yy >= m) break;
          tan = Math.max(tan, (hm[yy * m + xx]! - at) / (s * cellM));
        }
        sum += 1 / (1 + tan * tan);
      }
      open[y * m + x] = sum / dirs.length;
    }
}

const masks = new Uint8Array(m * m * 4);
const tint = new Uint8Array(m * m * 4);
const treeAt = makeGrid(m);
/** 0 where people live, 1 further out. */
const lived = makeGrid(m);
const byte = (v: number): number => Math.round(clamp01(v) * 255);
for (let y = 0; y < m; y++) {
  for (let x = 0; x < m; x++) {
    const i = y * m + x;
    const p = pos(i, m);
    const xl = Math.max(0, x - 1);
    const xr = Math.min(m - 1, x + 1);
    const yu = Math.max(0, y - 1);
    const yd = Math.min(m - 1, y + 1);
    const slope =
      Math.hypot(hm[y * m + xr]! - hm[y * m + xl]!, hm[yd * m + x]! - hm[yu * m + x]!) / (2 * cellM);
    const alt = hm[i]!;
    const d = Rm.distance[i]!;
    const above = alt - Rm.level[i]!;
    const hollow = clamp01(0.5 + (wide[i]! - broad[i]!) / 26);
    const flow = clamp01(Math.log2(1 + am[i]! / 4000) / 11);

    // Gravel: bars beside the river and the beds of side streams.
    const bars =
      (1 - smoothstep(4, 40, d - Rm.half[i]! + fbm2(p.x / 40, p.z / 40, 3, 81) * 34)) *
      (1 - smoothstep(0.8, 3.2, above));
    const beds =
      smoothstep(0.6, 0.8, flow) *
      (0.65 + 0.35 * noise2(p.x / 20, p.z / 20, 82)) *
      smoothstep(0.8, 1.5, d / Rm.floor[i]!);
    const gravel = clamp01(Math.max(bars, beds * 0.8, gm[i]!));

    // Forest: thick on shaded slopes and in hollows, broken by meadows, thin near people and above the tree line.
    const clumps = fbm2(p.x / 420, p.z / 420, 4, 83);
    const glades = fbm2(p.x / 95, p.z / 95, 3, 84);
    const line = 620 + clumps * 90 + hollow * 60;
    let trees = smoothstep(
      -0.06,
      0.2,
      clumps * 0.75 + glades * 0.42 + smoothstep(0.12, 0.42, slope) * 0.34 + (hollow - 0.5) * 0.5 - 0.03,
    );
    trees *= 1 - smoothstep(line - 90, line + 70, alt);
    trees *= 1 - smoothstep(0.95, 1.35, slope);
    // The valley floor is farmland: trees keep to the river bank and to rows between the fields.
    const floor = 1 - smoothstep(0.75, 1.25, (d + fbm2(p.x / 150, p.z / 150, 3, 85) * 90) / Rm.floor[i]!);
    const bankside =
      smoothstep(4, 14, d - Rm.half[i]!) *
      (1 - smoothstep(26, 60, d - Rm.half[i]!)) *
      smoothstep(-0.05, 0.25, noise2(p.x / 90, p.z / 90, 86));
    trees = lerp(
      trees,
      Math.max(bankside * 0.75, smoothstep(0.42, 0.55, glades + clumps * 0.4)),
      floor * smoothstep(80, 220, Rm.floor[i]!),
    );
    const flat = floor * smoothstep(90, 220, Rm.floor[i]!) * (1 - smoothstep(0.07, 0.16, slope));
    // Little woods among the fields, though not where somebody has to fly in.
    const nearSite = Math.min(...sites.map((s) => Math.hypot(p.x - s.x, p.z - s.z) - s.radius));
    if (flat > 0.5 && nearSite > 320 && plotAt(p.x, p.z).use === WOODLOT) trees = Math.max(trees, 0.85);
    trees *= 1 - smoothstep(0.03, 0.14, wm[i]!);
    trees *= 1 - gravel * 0.9;
    if (d < Rm.half[i]! + 3) trees = 0;
    for (const s of sites) {
      const q = Math.hypot(p.x - s.x, p.z - s.z);
      trees *= smoothstep(s.radius * 0.9, s.radius * 1.35 + glades * 40, q);
    }
    // Nor do bushes come up in a strip that is kept clear, however near the woods are.
    let kept = 1;
    for (const s of places)
      for (const c of s.clear ?? []) {
        // A tree grows where the mask says so between the cells. Clear a cell more, so none comes back.
        const q = toSite(s, p.x, p.z);
        const e = toSite({ x: c.x, z: c.z, heading: (c.turn * Math.PI) / 180 }, q.x, q.z);
        const spare = cellM * Math.SQRT2;
        if (Math.abs(e.x) < c.wide + spare && Math.abs(e.z) < c.long + spare) trees = kept = 0;
      }
    treeAt[i] = trees;

    // Loose stones gather below cliffs.
    const scree =
      smoothstep(0.42, 0.75, slope) *
      (1 - smoothstep(0.95, 1.25, slope)) *
      smoothstep(0.06, 0.6, sm[i]! + 0.35 * noise2(p.x / 60, p.z / 60, 87));

    masks[i * 4] = byte(trees);
    masks[i * 4 + 1] = byte(wm[i]!);
    masks[i * 4 + 2] = byte(gravel);
    masks[i * 4 + 3] = byte(scree);

    // Where there are fields at all. Which one a spot belongs to follows from its position, see src/world/plots.ts.
    const farmed = flat * smoothstep(40, 80, d) * (1 - smoothstep(0.05, 0.3, trees));
    lived[i] = kept * smoothstep(-10, 45, nearSite);
    tint[i * 4] = byte(open[i]! ** 1.4);
    tint[i * 4 + 1] = byte(
      0.35 +
        0.65 * flow * (0.6 + 0.4 * hollow) -
        smoothstep(0.3, 0.8, slope) * 0.2 +
        (1 - smoothstep(0, 60, d)) * 0.3,
    );
    tint[i * 4 + 2] = byte(farmed * smoothstep(0, 30, nearSite));
  }
}
// How near the woods are: ferns and bushes keep to their edge.
const near = blur(treeAt, m, 3);
for (let i = 0; i < m * m; i++) tint[i * 4 + 3] = byte(near[i]! * lived[i]!);
say('ground');

// ---- 7. Write it down.

const span = high - low;
const scale = 1 / 24;
const levels16 = new Uint16Array(n * n);
for (let i = 0; i < n * n; i++) levels16[i] = Math.round((h[i]! - low) / scale);
await mkdir(OUT, { recursive: true });
const files = {
  'height.bin': await packGrid({ n, channels: 1, bytes: 2, scale, offset: low }, levels16),
  'masks.bin': await packGrid({ n: m, channels: 4, bytes: 1, scale: 1 / 255, offset: 0 }, masks),
  'tint.bin': await packGrid({ n: m, channels: 4, bytes: 1, scale: 1 / 255, offset: 0 }, tint),
  'ways.bin': await packGrid({ n: m, channels: WAYS, bytes: 1, scale: 1 / WAY_STEPS, offset: 0 }, ways),
};
for (const [name, data] of Object.entries(files)) {
  await writeFile(join(OUT, name), data);
  console.log(`  ${name} ${(data.length / 1e6).toFixed(2)} MB`);
}
say(`written. Heights ${low.toFixed(0)} to ${high.toFixed(0)} m, a range of ${span.toFixed(0)}.`);

if (previewDir) {
  const px = new Uint8Array(m * m * 3);
  const L = [-0.62, 0.55, -0.56];
  for (let y = 0; y < m; y++)
    for (let x = 0; x < m; x++) {
      const i = y * m + x;
      const gx = (hm[y * m + Math.min(m - 1, x + 1)]! - hm[y * m + Math.max(0, x - 1)]!) / (2 * cellM);
      const gz = (hm[Math.min(m - 1, y + 1) * m + x]! - hm[Math.max(0, y - 1) * m + x]!) / (2 * cellM);
      const l = Math.hypot(gx, 1, gz);
      const lit = Math.max(0, (-gx * L[0]! + L[1]! - gz * L[2]!) / l);
      const t = treeAt[i]!;
      const slope = Math.hypot(gx, gz);
      let c: [number, number, number] = [150, 148, 92];
      const mix = (to: [number, number, number], k: number): void => {
        c = [lerp(c[0], to[0], k), lerp(c[1], to[1], k), lerp(c[2], to[2], k)];
      };
      const at = pos(i, m);
      const use = plotAt(at.x, at.z).use;
      mix(
        [
          [150, 148, 92],
          [124, 138, 66],
          [192, 164, 96],
          [96, 76, 56],
          [112, 124, 62],
          [186, 166, 116],
          [84, 92, 52],
          [40, 62, 38],
        ][use] as [number, number, number],
        tint[i * 4 + 2]! / 255,
      );
      mix([130, 126, 120], smoothstep(0.7, 1.1, slope));
      mix([238, 240, 246], smoothstep(700, 800, hm[i]!) * (1 - smoothstep(0.9, 1.3, slope)));
      mix([128, 104, 74], wm[i]!);
      mix([170, 166, 156], masks[i * 4 + 2]! / 255);
      mix([40, 62, 38], t);
      if (Rm.distance[i]! < Rm.half[i]!) c = [54, 104, 128];
      const s = (0.35 + 0.95 * lit) * (0.5 + 0.5 * open[i]!);
      px[i * 3] = Math.min(255, c[0] * s);
      px[i * 3 + 1] = Math.min(255, c[1] * s);
      px[i * 3 + 2] = Math.min(255, c[2] * s);
    }
  await mkdir(previewDir, { recursive: true });
  await sharp(px, { raw: { width: m, height: m, channels: 3 } })
    .png()
    .toFile(join(previewDir, 'map.png'));
  say('preview');
}
