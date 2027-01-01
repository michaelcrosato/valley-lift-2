import { lerp, wrapAngle } from '#kernel/index.ts';
import type { Point } from '#features/people/api.ts';

/** Ways of things that roll: from corner to corner, but round each of them in a bend. */

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);
/** So many metres from a spot in that direction, and so many to the right of it. */
export const off = (p: Point, heading: number, ahead: number, right = 0): Point => ({
  x: p.x + Math.sin(heading) * ahead + Math.cos(heading) * right,
  z: p.z - Math.cos(heading) * ahead + Math.sin(heading) * right,
});
const mix = (a: Point, b: Point, k: number): Point => ({ x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k) });

/** Into how many pieces a bend is cut. */
const PIECES = 7;
/** The same way with bends that begin so many metres before each corner, or half way to the one before. */
export const bent = (way: readonly Point[], before: number): Point[] => {
  const out: Point[] = [];
  for (const [i, corner] of way.entries()) {
    const [last, next] = [way[i - 1], way[i + 1]];
    if (!last || !next) {
      out.push(corner);
      continue;
    }
    const cut = (to: Point): Point =>
      mix(corner, to, Math.min(before / Math.max(1e-6, far(corner, to)), 0.5));
    const [from, to] = [cut(last), cut(next)];
    for (let k = 0; k <= PIECES; k++)
      out.push(mix(mix(from, corner, k / PIECES), mix(corner, to, k / PIECES), k / PIECES));
  }
  return out;
};
export const longOf = (way: readonly Point[]): number =>
  way.reduce((n, p, i) => n + (i > 0 ? far(way[i - 1]!, p) : 0), 0);

/** Where one is after so many metres. Before the beginning and after the end it goes on straight. */
export const spotOn = (way: readonly Point[], metres: number): Point => {
  let left = metres;
  for (let i = 1; i < way.length; i++) {
    const long = far(way[i - 1]!, way[i]!);
    if (left <= long || i === way.length - 1) return off(way[i - 1]!, toward(way[i - 1]!, way[i]!), left);
    left -= long;
  }
  return way[0]!;
};
/** And which way one goes there. */
export const headingOn = (way: readonly Point[], metres: number): number =>
  wrapAngle(toward(spotOn(way, metres - 0.15), spotOn(way, metres + 0.15)));
