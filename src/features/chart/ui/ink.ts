import { clamp01, hash2, lerp, smoothstep, vec3 } from '#kernel/index.ts';
import type { Block } from '#features/places/api.ts';
import { eachNear, FARM_KINDS, type Farm } from '#world/farm.ts';
import { WORLD_SIZE } from '#world/layout.ts';
import { deckAt, samplePath } from '#world/path.ts';
import { PASTURE, PLOUGHED, plotAt, SPROUTING, STUBBLE, WOODLOT } from '#world/plots.ts';
import { RIVER_LINE } from '#world/river.ts';
import { fromSite, type Road, type Site } from '#world/site.ts';
import { SNOW_LINE, TREES, type Terrain } from '#world/terrain.ts';

/** The whole valley on one sheet: pixels along a side, and how many of them make a metre. */
export const SHEET = 1536;
export const SCALE = SHEET / WORLD_SIZE;
/** It is drawn piece by piece, so that nobody has to wait for all of it. */
export const PIECES = 32;
const PIECE = SHEET / PIECES;

/** What of a canvas a pencil needs. */
export type Pencil = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'stroke'
  | 'fill'
  | 'fillRect'
  | 'strokeStyle'
  | 'fillStyle'
  | 'lineWidth'
>;

/** Something with walls, in the world. */
export interface Building {
  readonly x: number;
  readonly z: number;
  /** Clockwise from above, radians. */
  readonly turn: number;
  readonly wide: number;
  readonly long: number;
}

/** A road or a track, point by point. */
export interface Way {
  readonly road: boolean;
  readonly points: readonly { readonly x: number; readonly z: number; readonly bridge: boolean }[];
}
/** Points along a road, as far apart as a pencil line needs them. */
export const wayOf = ({ what, points }: Road): Way => ({
  road: what === 'road',
  points: samplePath(
    points.map(([x = 0, z = 0]) => ({ x, z })),
    what === 'road' ? 16 : 22,
  ).map(({ x, z, t }) => ({ x, z, bridge: deckAt(points, t) !== undefined })),
});

/** What there is to draw. */
export interface Land {
  readonly terrain: Terrain;
  readonly ways: readonly Way[];
  readonly farm: Farm;
  readonly buildings: readonly Building[];
  /** Poles of the telegraph, in order, with a gap where the line has one. */
  readonly poles: readonly { readonly x: number; readonly z: number; readonly broken: boolean }[];
}

const SOLID: readonly Block['kind'][] = ['building'];
/** The walls of a place that are big enough to be on a map. */
export const buildingsOf = (site: Site, blocks: readonly Block[]): Building[] =>
  blocks
    .filter((b) => SOLID.includes(b.kind) && Math.min(b.size[0], b.size[2]) > 2.5)
    .map((b) => ({
      ...fromSite(site, b.x, b.z),
      turn: site.heading + (b.turn * Math.PI) / 180,
      wide: b.size[0],
      long: b.size[2],
    }));

const LEAD = 'rgb(58 52 46 / 0.78)';
const FAINT = 'rgb(70 62 52 / 0.42)';
const WATER = 'rgb(160 180 184)';
const BANK = 'rgb(48 78 104 / 0.85)';
const WOODS = 'rgb(66 82 54 / 0.62)';
const CANOPY = 'rgb(96 116 74 / 0.22)';
const GRAVEL = 'rgb(236 222 190 / 0.9)';
const BRICK = 'rgb(92 40 30 / 0.92)';
/** A thin wash of colour over a field, by its use. */
const FIELDS: Readonly<Record<number, string>> = {
  [PASTURE]: 'rgb(126 142 84 / 0.16)',
  [STUBBLE]: 'rgb(198 162 84 / 0.24)',
  [PLOUGHED]: 'rgb(122 88 58 / 0.24)',
  [SPROUTING]: 'rgb(122 150 74 / 0.24)',
  [WOODLOT]: CANOPY,
};
const HAYLAND = 'rgb(170 158 88 / 0.14)';
/** Buildings of the farms, and how wide and long they are. */
const BARNS: Readonly<Partial<Record<(typeof FARM_KINDS)[number], readonly [number, number]>>> = {
  barn: [9, 14],
  shelter: [5, 7],
  ruin: [7, 9],
};

/** From metres to pixels of the sheet, and back. */
export const at = (metres: number): number => (metres + WORLD_SIZE / 2) * SCALE;
const from = (px: number): number => px / SCALE - WORLD_SIZE / 2;

const n = vec3();

/** Draws one piece of the sheet, with everything whose middle is in it. Hands shake a little, but always the same. */
export const drawPiece = (g: Pencil, land: Land, i: number, j: number): void => {
  const { terrain } = land;
  const [x0, y0] = [i * PIECE, j * PIECE];
  const inside = (x: number, y: number): boolean => x >= x0 && x < x0 + PIECE && y >= y0 && y < y0 + PIECE;
  const line = (width: number, colour: string, points: readonly (readonly [number, number])[]): void => {
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.beginPath();
    for (const [k, [x, y]] of points.entries())
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    g.stroke();
  };

  // The ground: a wash for each field, and a line where one ends.
  const DOT = 2;
  const idAt = (x: number, z: number): string => plotAt(x, z).id.join();
  for (let y = y0; y < y0 + PIECE; y += DOT)
    for (let x = x0; x < x0 + PIECE; x += DOT) {
      const [wx, wz] = [from(x + 1), from(y + 1)];
      // A thumb has gone over the side of every hill that the light doesn't reach.
      terrain.normal(n, wx, wz);
      const shade = clamp01(n.x * 0.6 + n.z * 0.8) * 0.42;
      if (shade > 0.03) {
        g.fillStyle = `rgb(84 72 62 / ${shade.toFixed(2)})`;
        g.fillRect(x, y, DOT, DOT);
      }
      if (terrain.farmed(wx, wz) < 0.5) continue;
      const p = plotAt(wx, wz);
      g.fillStyle = FIELDS[p.use] ?? HAYLAND;
      g.fillRect(x, y, DOT, DOT);
      const own = p.id.join();
      const step = DOT / SCALE;
      if (own === idAt(wx + step, wz) && own === idAt(wx, wz + step)) continue;
      g.fillStyle = FAINT;
      g.fillRect(x + 0.6, y + 0.6, 0.9, 0.9);
    }

  // Slopes: strokes the way the water runs, the thicker the steeper, and the light comes from the upper left.
  const GAP = 6.5;
  for (let r = Math.ceil(y0 / GAP); r * GAP < y0 + PIECE; r++)
    for (let c = Math.ceil(x0 / GAP); c * GAP < x0 + PIECE; c++) {
      const x = (c + 0.7 * (hash2(c, r, 71) - 0.5) + (r % 2) * 0.5) * GAP;
      const y = (r + 0.5 * (hash2(c, r, 72) - 0.5)) * GAP;
      const [wx, wz] = [from(x), from(y)];
      terrain.normal(n, wx, wz);
      const flat = Math.hypot(n.x, n.z);
      const steep = flat / Math.max(0.05, n.y);
      const trees = terrain.mask(TREES, wx, wz);
      if (steep < 0.2 || terrain.way(wx, wz).road < 14) continue;
      const [dx, dy] = [n.x / flat, n.z / flat];
      const dark = 0.5 + 0.5 * (dx * 0.6 + dy * 0.8);
      const heavy = clamp01((steep - 0.2) / 0.9);
      const snow = smoothstep(SNOW_LINE - 40, SNOW_LINE + 40, terrain.height(wx, wz));
      const alpha = lerp(0.24, 0.86, heavy) * lerp(0.35, 1, dark) * (1 - 0.55 * snow) * (1 - 0.4 * trees);
      const long = lerp(3.4, 7.6, heavy);
      const wide = lerp(0.45, 1.25, heavy * dark);
      const colour = snow > 0.5 ? '74 90 112' : '66 58 50';
      line(wide, `rgb(${colour} / ${alpha.toFixed(2)})`, [
        [x - (dx * long) / 2, y - (dy * long) / 2],
        [x + (dx * long) / 2 + (hash2(c, r, 73) - 0.5), y + (dy * long) / 2],
      ]);
    }

  // Woods: little trees that all stand upright, from the back to the front.
  const STAND = 5.625;
  for (let r = Math.ceil(y0 / STAND); r * STAND < y0 + PIECE; r++)
    for (let c = Math.ceil(x0 / STAND); c * STAND < x0 + PIECE; c++) {
      const x = (c + 0.8 * (hash2(c, r, 74) - 0.5) + (r % 2) * 0.5) * STAND;
      const y = (r + 0.6 * (hash2(c, r, 75) - 0.5)) * STAND;
      const [wx, wz] = [from(x), from(y)];
      if (terrain.mask(TREES, wx, wz) < 0.3 + 0.35 * hash2(c, r, 76)) continue;
      const tall = lerp(3.6, 5.4, hash2(c, r, 77));
      g.fillStyle = CANOPY;
      g.beginPath();
      g.moveTo(x - 2, y + 0.4);
      g.lineTo(x, y - tall);
      g.lineTo(x + 2, y + 0.4);
      g.closePath();
      g.fill();
      line(0.7, WOODS, [
        [x - 1.9, y + 0.3],
        [x, y - tall],
        [x + 1.9, y + 0.3],
      ]);
      line(0.6, WOODS, [
        [x + 0.6, y - tall * 0.5],
        [x + 0.9, y + 0.2],
      ]);
    }

  // The river: blue, with both banks in a harder pencil.
  RIVER_LINE.forEach((p, k) => {
    const q = RIVER_LINE[k + 1];
    if (!q || !inside(at(p.x), at(p.z))) return;
    const half = p.half * SCALE;
    const [px, py] = [at(p.x), at(p.z)];
    const [qx, qy] = [at(q.x), at(q.z)];
    line(half * 2, WATER, [
      [px, py],
      [qx + (qx - px) * 0.08, qy + (qy - py) * 0.08],
    ]);
    for (const side of [-half, half])
      line(0.8, BANK, [
        [px - p.dz * side, py + p.dx * side],
        [qx - q.dz * side, qy + q.dx * side],
      ]);
  });

  // Roads: two lines with the gravel between them. A track is a row of dashes, and a bridge has thick sides.
  for (const { road, points } of land.ways)
    points.forEach((p, k) => {
      const q = points[k + 1];
      if (!q || !inside(at(p.x), at(p.z))) return;
      const ends = [
        [at(p.x), at(p.z)],
        [at(q.x), at(q.z)],
      ] as const;
      if (road) {
        line(p.bridge ? 4.2 : 3, p.bridge ? BRICK : LEAD, ends);
        line(1.5, GRAVEL, ends);
      } else if (k % 2 === 0) line(1, LEAD, ends);
    });

  for (const { x, z, broken } of land.poles) {
    const [px, py] = [at(x), at(z)];
    if (!inside(px, py)) continue;
    line(0.6, broken ? FAINT : LEAD, [
      [px, py + 1.4],
      [px, py - 2],
    ]);
    if (!broken)
      line(0.6, LEAD, [
        [px - 1.2, py - 1.5],
        [px + 1.2, py - 1.5],
      ]);
  }

  const house = ({ x, z, turn, wide, long }: Building): void => {
    // As big as they are, but never so small that nobody sees them.
    const [w, l] = [Math.max(1.5, (wide * SCALE) / 2 + 0.5), Math.max(1.5, (long * SCALE) / 2 + 0.5)];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    g.fillStyle = BRICK;
    g.beginPath();
    for (const [a, b] of [
      [-w, -l],
      [w, -l],
      [w, l],
      [-w, l],
    ] as const)
      g.lineTo(at(x) + a * c - b * s, at(z) + a * s + b * c);
    g.closePath();
    g.fill();
  };
  for (const b of land.buildings) if (inside(at(b.x), at(b.z))) house(b);
  eachNear(land.farm, from(x0 + PIECE / 2), from(y0 + PIECE / 2), (PIECE / SCALE) * 0.75, (t, o) => {
    const size = BARNS[FARM_KINDS[t[o + 3]!]!];
    const [x, z] = [t[o]!, t[o + 2]!];
    if (size && inside(at(x), at(z)))
      house({ x, z, turn: -t[o + 4]!, wide: size[0] * t[o + 5]!, long: size[1] * t[o + 5]! });
  });
};
