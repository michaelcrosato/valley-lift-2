import { clamp01, fbm2, smoothstep } from '#kernel/index.ts';
import { samplePath } from './path.ts';
import { fromSite, type Site } from './site.ts';
import { RUT, WHEELS } from './ways.ts';

/** Metres along one side of the square of ground around a place that is painted in detail. */
export const YARD = 256;

/**
 * What people have done to the ground: worn it bare, walked a path, driven over it, spread gravel, spilt something, only
 * kept the grass short, or laid something flat on it that no grass comes through.
 */
export type MarkKind = 'earth' | 'path' | 'ruts' | 'gravel' | 'stain' | 'short' | 'covered';

/** One stroke on the ground, in the place's own axes. A single point makes a round patch. */
export interface Mark {
  readonly what: string;
  /** Half its width. For ruts it only says how far the grass beside them is worn. */
  readonly width: number;
  readonly points: readonly (readonly number[])[];
  /** How much of it, 0 to 1. */
  readonly much?: number;
}

/** How much of the last number means short grass. Above it, nothing grows there at all. */
export const SHORT = 0.8;

/** What a kind of mark leaves: bare earth, gravel, wet or dark, short grass. */
const LEAVES: Record<MarkKind, readonly [number, number, number, number]> = {
  earth: [1, 0, 0, SHORT],
  path: [0.9, 0, 0.12, SHORT],
  ruts: [1, 0, 0.55, SHORT],
  gravel: [0.35, 1, 0, SHORT],
  stain: [0.8, 0, 1, SHORT],
  short: [0, 0, 0, SHORT],
  covered: [0, 0, 0, 1],
};

/**
 * Paints the ground around a place as n by n cells, row by row from the north-west: bare, gravel, wet, short grass. The
 * terrain generator averages it into the maps of the whole valley and the picture draws it as it is, so both agree.
 */
export const paintYard = (site: Site, n: number): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(n * n * 4);
  for (const mark of site.marks ?? []) paintMark(out, n, site, mark);
  return out;
};

/** Adds one mark. Painting a whole yard finely takes a few hundred milliseconds, so the game does it a mark at a time. */
export const paintMark = (out: Uint8Array, n: number, site: Site, mark: Mark): void => {
  const cell = YARD / n;
  const x0 = site.x - YARD / 2;
  const z0 = site.z - YARD / 2;
  const leaves = LEAVES[mark.what as MarkKind] as (typeof LEAVES)[MarkKind] | undefined;
  if (!leaves) throw new Error(`Nothing on the ground is called "${mark.what}"`);
  const spots = mark.points.map(([x, z]) => fromSite(site, x!, z!));
  const line = spots.length > 1 ? samplePath(spots, 1.2) : spots;
  const ruts = mark.what === 'ruts';
  const reach = mark.width * 1.7 + (ruts ? WHEELS : 0) + 1;

  // Distance to the line, kept only for the cells near it.
  const lo = (v: number): number => Math.max(0, Math.floor(v / cell));
  const hi = (v: number): number => Math.min(n - 1, Math.ceil(v / cell));
  const i0 = lo(Math.min(...line.map((p) => p.x)) - reach - x0);
  const i1 = hi(Math.max(...line.map((p) => p.x)) + reach - x0);
  const j0 = lo(Math.min(...line.map((p) => p.z)) - reach - z0);
  const j1 = hi(Math.max(...line.map((p) => p.z)) + reach - z0);
  const wide = i1 - i0 + 1;
  if (wide <= 0 || j1 < j0) return;
  const near = new Float32Array(wide * (j1 - j0 + 1)).fill(Infinity);
  for (let k = 0; k < Math.max(1, line.length - 1); k++) {
    const a = line[k]!;
    const b = line[k + 1] ?? a;
    const ux = b.x - a.x;
    const uz = b.z - a.z;
    const l2 = Math.max(1e-9, ux * ux + uz * uz);
    for (
      let j = Math.max(j0, lo(Math.min(a.z, b.z) - reach - z0));
      j <= Math.min(j1, hi(Math.max(a.z, b.z) + reach - z0));
      j++
    )
      for (
        let i = Math.max(i0, lo(Math.min(a.x, b.x) - reach - x0));
        i <= Math.min(i1, hi(Math.max(a.x, b.x) + reach - x0));
        i++
      ) {
        const px = x0 + (i + 0.5) * cell - a.x;
        const pz = z0 + (j + 0.5) * cell - a.z;
        const t = clamp01((px * ux + pz * uz) / l2);
        const o = (j - j0) * wide + i - i0;
        near[o] = Math.min(near[o]!, Math.hypot(px - ux * t, pz - uz * t));
      }
  }

  const much = mark.much ?? 1;
  const wander = Math.min(mark.width, 4) * 0.75;
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const d = near[(j - j0) * wide + i - i0]!;
      if (d > reach) continue;
      const o = (j * n + i) * 4;
      if (mark.what === 'covered') {
        // Cloth has a clean edge.
        if (d < mark.width) out[o + 3] = 255;
        continue;
      }
      const x = x0 + (i + 0.5) * cell;
      const z = z0 + (j + 0.5) * cell;
      // Deep inside a wide patch nothing below can change the answer.
      const rough = !ruts && d + wander < mark.width * 0.55 ? 0 : fbm2(x / 3.1, z / 3.1, 4, 71);
      const edge = d + rough * wander;
      const grass = 1 - smoothstep(mark.width * 0.6, mark.width * 1.45, edge);
      let bare = 1 - smoothstep(mark.width * 0.55, mark.width * 1.1, edge);
      let wet = bare;
      if (ruts) {
        const off = Math.abs(d - WHEELS) + rough * 0.12;
        const rut = 1 - smoothstep(RUT * 0.7, RUT * 1.7, off);
        bare = Math.max(rut, (0.35 + rough) * (1 - smoothstep(WHEELS, WHEELS + mark.width, d)));
        wet = rut * smoothstep(-0.25, 0.3, fbm2(x / 7.3, z / 7.3, 2, 72));
      }
      const lay = (c: number, k: number): void => {
        out[o + c] = Math.max(out[o + c]!, Math.round(clamp01(leaves[c]! * k * much) * 255));
      };
      lay(0, bare);
      lay(1, bare);
      lay(2, wet);
      lay(3, grass);
    }
};
