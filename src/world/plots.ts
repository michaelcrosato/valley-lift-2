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
  const luck = hash2(b * 16 + k, r, 306);
  let use = PASTURE;
  while (use < SHARE.length && luck > SHARE[use]!) use++;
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

const f = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/** The same in the shader. `npm run browser:agree` compares the two. */
export const PLOTS_GLSL = /* glsl */ `
float plotLuck(ivec2 p, int seed) {
  uint h = uint(p.x) * 0x27d4eb2du ^ uint(p.y) * 0x165667b1u ^ uint(seed) * 0x9e3779b1u;
  h = (h ^ (h >> 15)) * 0x85ebca77u;
  h = (h ^ (h >> 13)) * 0xc2b2ae3du;
  return float(h ^ (h >> 16)) / 4294967296.0;
}
struct Plot { vec2 at, size, uv; ivec2 id; bool turned; int use; float lane; };
vec2 toPlots(vec2 p) {
  vec2 w = p + 40.0 * sin(p.yx * vec2(0.0045, 0.0049) + vec2(0.7, 2.1))
    + 14.0 * sin(vec2(p.x + p.y, p.x - p.y) * vec2(0.0097, 0.0103) + vec2(0.0, 1.1));
  return vec2(w.x * ${f(C)} + w.y * ${f(S)}, w.y * ${f(C)} - w.x * ${f(S)});
}
float rowEdge(int r) { return (float(r) + ${f(STRAY)} * (plotLuck(ivec2(r, 0), 301) - 0.5)) * ${f(ROW)}; }
float blockEdge(int b, int r, float shift) { return (float(b) + ${f(STRAY)} * (plotLuck(ivec2(b, r), 302) - 0.5) + shift) * ${f(BLOCK)}; }
Plot plotAt(vec2 xz) {
  Plot q;
  q.uv = toPlots(xz);
  int r = int(floor(q.uv.y / ${f(ROW)}));
  float v0 = rowEdge(r), v1 = rowEdge(r + 1);
  if (q.uv.y < v0) { r--; v1 = v0; v0 = rowEdge(r); }
  else if (q.uv.y >= v1) { r++; v0 = v1; v1 = rowEdge(r + 1); }
  float shift = plotLuck(ivec2(0, r), 303);
  int b = int(floor(q.uv.x / ${f(BLOCK)} - shift));
  float u0 = blockEdge(b, r, shift), u1 = blockEdge(b + 1, r, shift);
  if (q.uv.x < u0) { b--; u1 = u0; u0 = blockEdge(b, r, shift); }
  else if (q.uv.x >= u1) { b++; u0 = u1; u1 = blockEdge(b + 1, r, shift); }
  vec2 at = q.uv - vec2(u0, v0), size = vec2(u1 - u0, v1 - v0);
  int line = at.y < size.y * 0.5 ? r : r + 1;
  q.lane = plotLuck(ivec2(line, int(floor(q.uv.x / ${f(LANE)}))), 307) < ${f(LANES)} ? min(at.y, size.y - at.y) : 1e6;
  q.turned = plotLuck(ivec2(b, r), 304) > 0.6;
  if (q.turned) { at = at.yx; size = size.yx; }
  float strips = max(1.0, floor(size.y / (34.0 + 62.0 * plotLuck(ivec2(b, r), 305)) + 0.5));
  float k = min(strips - 1.0, floor(at.y / size.y * strips));
  q.size = vec2(size.x, size.y / strips);
  q.at = vec2(at.x, at.y - k * q.size.y);
  q.id = ivec2(b * 16 + int(k), r);
  float luck = plotLuck(q.id, 306);
  q.use = ${SHARE.map((v, i) => `luck <= ${f(v)} ? ${i}`).join(' : ')} : ${SHARE.length};
  return q;
}
`;
