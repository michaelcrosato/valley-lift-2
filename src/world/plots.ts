import { hash2 } from '#kernel/index.ts';

/**
 * How the valley floor is split into fields.
 *
 * Nothing is stored. Which field a spot belongs to follows from its position alone, worked out here for the simulation
 * and in the same steps in the shader below. So a border stays sharp however low you fly, and hedges stand exactly on it.
 *
 * The floor is cut into blocks, and each block into a few strips lying side by side, the way land looks after it has been
 * shared out among heirs for some hundred years. The map of the land only says where there are fields at all.
 */

/** What a field is used for this autumn. */
export const PASTURE = 0;
export const HAY = 1;
export const STUBBLE = 2;
export const PLOUGHED = 3;
export const SPROUTING = 4;
export const UNCUT = 5;
export const ROOTS = 6;
export const WOODLOT = 7;
/** Up to which share of all fields each use goes, in the order above. The last one gets the rest. */
const SHARE = [0.28, 0.51, 0.67, 0.77, 0.84, 0.91, 0.96] as const;

/** Depth of a row of blocks and usual length of a block, in metres. */
const ROW = 220;
const BLOCK = 200;
/** Fields lie a little askew to the map. */
const C = 0.86;
const S = 0.510294;
/** How far borders stray from where an even grid would have them, as a share of the grid. */
const STRAY = 0.3;

/** Some of the lines between rows of blocks are farm tracks, this many metres at a time. */
const LANE = 340;
const LANES = 0.5;

export interface Plot {
  /** Metres along it and across it, from one corner, and how long and wide it is. */
  readonly along: number;
  readonly across: number;
  readonly long: number;
  readonly wide: number;
  /** Runs across the rows of blocks, not along them. */
  readonly turned: boolean;
  readonly use: number;
  /** Two numbers that are its own, whole and the same every time. */
  readonly id: readonly [number, number];
  /** Metres to the middle of the farm track beside its block, or Infinity if there is none. */
  readonly lane: number;
}

/** From the map to a flat grid that the fields are laid out on. Bends a little, so no border is dead straight. */
export const toPlots = (x: number, z: number): { u: number; v: number } => {
  const a = x + 40 * Math.sin(z * 0.0045 + 0.7) + 14 * Math.sin((x + z) * 0.0097);
  const b = z + 40 * Math.sin(x * 0.0049 + 2.1) + 14 * Math.sin((x - z) * 0.0103 + 1.1);
  return { u: a * C + b * S, v: b * C - a * S };
};

/** And back, to within a centimetre. */
export const fromPlots = (u: number, v: number): { x: number; z: number } => {
  const a = u * C - v * S;
  const b = u * S + v * C;
  let x = a;
  let z = b;
  for (let i = 0; i < 12; i++) {
    const nx = a - 40 * Math.sin(z * 0.0045 + 0.7) - 14 * Math.sin((x + z) * 0.0097);
    z = b - 40 * Math.sin(x * 0.0049 + 2.1) - 14 * Math.sin((x - z) * 0.0103 + 1.1);
    x = nx;
  }
  return { x, z };
};

/** Where a row of blocks starts. */
export const rowEdge = (r: number): number => (r + STRAY * (hash2(r, 0, 301) - 0.5)) * ROW;
/** Where a block starts within its row. */
export const blockEdge = (b: number, r: number): number =>
  (b + STRAY * (hash2(b, r, 302) - 0.5) + hash2(0, r, 303)) * BLOCK;

/** Which row and which block a spot on the flat grid is in. */
export const blockAt = (u: number, v: number): { b: number; r: number } => {
  let r = Math.floor(v / ROW);
  if (v < rowEdge(r)) r--;
  else if (v >= rowEdge(r + 1)) r++;
  let b = Math.floor(u / BLOCK - hash2(0, r, 303));
  if (u < blockEdge(b, r)) b--;
  else if (u >= blockEdge(b + 1, r)) b++;
  return { b, r };
};

/** Whether the line above row r is a farm track here. */
export const laneAt = (u: number, r: number): boolean => hash2(r, Math.floor(u / LANE), 307) < LANES;

/** How a block is shared out: how many strips, and whether they run across the rows. */
export const stripsIn = (b: number, r: number): { strips: number; turned: boolean } => {
  const turned = hash2(b, r, 304) > 0.6;
  const span = turned ? blockEdge(b + 1, r) - blockEdge(b, r) : rowEdge(r + 1) - rowEdge(r);
  return { strips: Math.max(1, Math.round(span / (34 + 62 * hash2(b, r, 305)))), turned };
};

/** What stands on a line between fields: a hedge, a wall or fence, or nothing. */
export type Border = 'hedge' | 'built' | 'open';
const border = (luck: number, hedge: number, built: number): Border =>
  luck < hedge ? 'hedge' : luck < built ? 'built' : 'open';
/** Above a block, on the line between two rows. */
export const rowBorder = (b: number, r: number): Border => border(hash2(b, r, 540), 0.42, 0.86);
/** At the start of a block, between it and the one before. */
export const blockBorder = (b: number, r: number): Border => border(hash2(b, r, 541), 0.36, 0.78);
/** Between strip k of a block and the one before. */
export const stripBorder = (b: number, k: number, r: number): Border =>
  border(hash2(b * 16 + k, r, 542), 0.13, 0.27);

const useOf = (luck: number): number => {
  let use = PASTURE;
  while (use < SHARE.length && luck > SHARE[use]!) use++;
  return use;
};

export const plotAt = (x: number, z: number): Plot => {
  const { u, v } = toPlots(x, z);
  const { b, r } = blockAt(u, v);
  const u0 = blockEdge(b, r);
  const v0 = rowEdge(r);
  const du = blockEdge(b + 1, r) - u0;
  const dv = rowEdge(r + 1) - v0;
  const { strips, turned } = stripsIn(b, r);
  const span = turned ? du : dv;
  const across = turned ? u - u0 : v - v0;
  const k = Math.min(strips - 1, Math.floor((across / span) * strips));
  const use = useOf(hash2(b * 16 + k, r, 306));
  const line = v - v0 < dv / 2 ? r : r + 1;
  const lane = laneAt(u, line) ? Math.min(v - v0, v0 + dv - v) : Infinity;
  return {
    along: turned ? v - v0 : u - u0,
    across: across - (k * span) / strips,
    long: turned ? dv : du,
    wide: span / strips,
    turned,
    use,
    id: [b * 16 + k, r],
    lane,
  };
};

/** A picture of numbers for the shader. */
export interface PlotMap {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer>;
}

/** Rows, blocks and stretches of farm track, counted around in a circle: more than there are in the valley. */
const AROUND = 64;
/** Strips a block has at most. */
const STRIPS = 8;
/** Half a block, in which there is never more than one border. */
const HALF = BLOCK / 2;

/**
 * Everything about the fields that was left to chance, for the shader. A graphics card is slow at drawing lots, and every
 * pixel of the ground would have to draw a dozen.
 *
 * - rows: for the line between two rows and a stretch along it, where the line before it runs, where it runs, where the
 *   next one does, and whether it is a farm track.
 * - blocks: for half a block and a row, the border before, the one here or next, the one after, and in one number how
 *   the blocks on either side of the middle one are shared out.
 * - strips: what each is used for, and two numbers that are its own.
 */
export const plotMaps = (): { rows: PlotMap; blocks: PlotMap; strips: PlotMap } => {
  const whole = (i: number, n: number): number => (i < n / 2 ? i : i - n);
  const rows = new Float32Array(AROUND * AROUND * 4);
  for (let j = 0; j < AROUND; j++)
    for (let i = 0; i < AROUND; i++) {
      const r = whole(j, AROUND);
      const lane = laneAt((whole(i, AROUND) + 0.5) * LANE, r) ? 1 : 0;
      rows.set([rowEdge(r - 1), rowEdge(r), rowEdge(r + 1), lane], (j * AROUND + i) * 4);
    }
  const blocks = new Float32Array(2 * AROUND * AROUND * 4);
  const strips = new Uint8Array(AROUND * STRIPS * AROUND * 4);
  for (let j = 0; j < AROUND; j++) {
    const r = whole(j, AROUND);
    const about = (b: number): number => {
      const { strips: n, turned } = stripsIn(b, r);
      return (((b % AROUND) + AROUND) % AROUND) + (n - 1) * AROUND + (turned ? AROUND * STRIPS : 0);
    };
    for (let i = 0; i < 2 * AROUND; i++) {
      const from = whole(i, 2 * AROUND) * HALF;
      let b = Math.floor(from / BLOCK) - 2;
      while (blockEdge(b, r) < from) b++;
      const edges = [blockEdge(b - 1, r), blockEdge(b, r), blockEdge(b + 1, r)];
      blocks.set([...edges, about(b - 1) + about(b) * AROUND * STRIPS * 2], (j * 2 * AROUND + i) * 4);
    }
    for (let i = 0; i < AROUND; i++)
      for (let k = 0; k < STRIPS; k++) {
        const id = whole(i, AROUND) * 16 + k;
        const own = [311, 312].map((seed) => Math.round(hash2(id, r, seed) * 255));
        strips.set([useOf(hash2(id, r, 306)), ...own, 255], ((j * AROUND + i) * STRIPS + k) * 4);
      }
  }
  return {
    rows: { width: AROUND, height: AROUND, data: rows },
    blocks: { width: 2 * AROUND, height: AROUND, data: blocks },
    strips: { width: AROUND * STRIPS, height: AROUND, data: strips },
  };
};

const f = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/** The same in the shader. `npm run browser:agree` compares the two. */
export const PLOTS_GLSL = /* glsl */ `
uniform sampler2D uPlotRows, uPlotBlocks, uPlotStrips;
struct Plot { vec2 at, size, uv, luck; bool turned; int use; float lane; };
vec2 toPlots(vec2 p) {
  vec2 w = p + 40.0 * sin(p.yx * vec2(0.0045, 0.0049) + vec2(0.7, 2.1))
    + 14.0 * sin(vec2(p.x + p.y, p.x - p.y) * vec2(0.0097, 0.0103) + vec2(0.0, 1.1));
  return vec2(w.x * ${f(C)} + w.y * ${f(S)}, w.y * ${f(C)} - w.x * ${f(S)});
}
Plot plotAt(vec2 xz) {
  Plot q;
  q.uv = toPlots(xz);
  // The nearest line between two rows, and the ones on either side of it.
  int r = int(floor(q.uv.y / ${f(ROW)} + 0.5));
  vec4 row = texelFetch(uPlotRows, ivec2(int(floor(q.uv.x / ${f(LANE)})), r) & ${AROUND - 1}, 0);
  bool below = q.uv.y >= row.y;
  vec2 v = below ? row.yz : row.xy;
  if (!below) r--;
  vec4 block = texelFetch(uPlotBlocks, ivec2(int(floor(q.uv.x / ${f(HALF)})) & ${2 * AROUND - 1}, r & ${AROUND - 1}), 0);
  bool past = q.uv.x >= block.y;
  vec2 u = past ? block.yz : block.xy;
  int about = (int(block.w) >> (past ? ${Math.log2(AROUND * STRIPS * 2)} : 0)) & ${AROUND * STRIPS * 2 - 1};
  vec2 at = q.uv - vec2(u.x, v.x), size = vec2(u.y - u.x, v.y - v.x);
  q.lane = row.w > 0.5 ? abs(q.uv.y - row.y) : 1e6;
  q.turned = about >= ${AROUND * STRIPS};
  if (q.turned) { at = at.yx; size = size.yx; }
  float strips = float(((about >> ${Math.log2(AROUND)}) & ${STRIPS - 1}) + 1);
  float k = min(strips - 1.0, floor(at.y / size.y * strips));
  q.size = vec2(size.x, size.y / strips);
  q.at = vec2(at.x, at.y - k * q.size.y);
  vec4 own = texelFetch(uPlotStrips, ivec2((about & ${AROUND - 1}) * ${STRIPS} + int(k), r & ${AROUND - 1}), 0);
  q.use = int(own.x * 255.0 + 0.5);
  q.luck = own.yz;
  return q;
}
`;
