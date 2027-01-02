import { ROAD as VALLEY } from '#world/layout.ts';
import { deckAt, samplePath } from '#world/path.ts';
import { BREAKS, inBridge, ROAD as DECK } from '#features/narrows/api.ts';
import type { Point } from '#features/people/api.ts';

/** Somewhere on the road, and which way it goes there. `y` is the height of the bridge under it, null on the ground. */
export interface OnRoad extends Point {
  readonly y: number | null;
  readonly heading: number;
}

const STEP = 2;
interface Piece extends Point {
  readonly s: number;
  readonly deck: boolean;
}

/** The valley road on the far bank, from where it breaks off at the gap in Six Arch out to the edge of the map. */
const road: readonly Piece[] = (() => {
  const all = samplePath(
    VALLEY.points.map(([x = 0, z = 0]) => ({ x, z })),
    STEP,
  );
  const gap = inBridge(0, BREAKS.far);
  const far = (p: Point): number => Math.hypot(p.x - gap.x, p.z - gap.z);
  const last = all.reduce((best, p, i) => (far(p) < far(all[best]!) ? i : best), 0);
  const { s } = all[last]!;
  return all
    .slice(0, last + 1)
    .reverse()
    .map((p) => ({ x: p.x, z: p.z, s: s - p.s, deck: deckAt(VALLEY.points, p.t) !== undefined }));
})();

/** The number of the last piece that begins no further out than this. */
const pieceAt = (s: number): number => {
  let lo = 0;
  let hi = road.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (road[mid]!.s <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};
const spotAt = (s: number): Point & { readonly deck: boolean } => {
  const i = pieceAt(s);
  const [a, b] = [road[i]!, road[i + 1]!];
  const f = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1)));
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, deck: a.deck && b.deck };
};

/**
 * Where one is so many metres out along the road from the gap, and so many to the right of its middle. The heading is that
 * of somebody who walks out.
 */
export const roadAt = (s: number, off = 0): OnRoad => {
  const { x, z, deck } = spotAt(s);
  const [a, b] = [spotAt(s - 1.5), spotAt(s + 1.5)];
  const heading = Math.atan2(b.x - a.x, a.z - b.z);
  return {
    x: x + Math.cos(heading) * off,
    z: z + Math.sin(heading) * off,
    y: deck ? DECK : null,
    heading,
  };
};

/** How far out along the road the spot on it is that is nearest to this, and how far to the right of it this is. */
export const alongRoad = ({ x, z }: Point): { s: number; off: number } => {
  let best = 0;
  let least = Infinity;
  for (const [i, p] of road.entries()) {
    const away = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (away < least) [best, least] = [i, away];
  }
  let s = road[best]!.s;
  for (let step = STEP; step > 0.02; step /= 2) {
    const away = (at: number): number => {
      const p = spotAt(at);
      return (p.x - x) ** 2 + (p.z - z) ** 2;
    };
    const here = away(s);
    if (away(s + step) < here) s += step;
    else if (away(s - step) < here) s -= step;
  }
  s = Math.max(0, s);
  const p = roadAt(s);
  return { s, off: (x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading) };
};
