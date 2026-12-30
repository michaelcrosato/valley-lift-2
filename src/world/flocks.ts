import { hash2 } from '#kernel/index.ts';
import { war } from './front.ts';
import { WORLD_SIZE } from './layout.ts';
import { blockAt, blockEdge, fromPlots, PASTURE, plotAt, rowEdge, stripsIn, toPlots } from './plots.ts';
import { waterLevel } from './river.ts';
import { TREES, type Terrain } from './terrain.ts';

/**
 * Which pastures have sheep on them. Like the walls and the hay it follows from where the fields are, so nothing is
 * stored, and it is the same flock every time you come by.
 */
export interface Fold {
  /** Its own number, whole and the same every time. */
  readonly id: number;
  /** Where they are when nobody has disturbed them. */
  readonly x: number;
  readonly z: number;
  readonly count: number;
  /** The land they do not leave, on the flat grid of the fields: there is a wall or a hedge on it, or the next man’s. */
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

/** What share of the pastures that would do has a flock on it, and how many there are in one. */
const HAVE = 0.7;
const FEW = 9;
const MANY = 24;
/** They keep this far from the border of a field, metres: a wall is thick, and a hedge is thicker. */
const OFF = 2.6;
/** And off the farm tracks that run along some of them. */
const LANE = 5.4;
/** A pasture is looked at this many metres at a time, and has to be at least so long and so wide. */
const ROW = 9;
const LONG = 50;
const WIDE = 22;
/** Nobody lets them graze where people live, or where shells fall. */
const FAR = 95;
const CALM = 0.02;

interface Spot {
  readonly x: number;
  readonly z: number;
}
const share = (t: Terrain, homes: readonly Spot[]): Fold[] => {
  const out: Fold[] = [];
  const half = WORLD_SIZE / 2 - 100;
  const good = (x: number, z: number): boolean =>
    Math.max(Math.abs(x), Math.abs(z)) < half &&
    t.farmed(x, z) > 0.5 &&
    t.mask(TREES, x, z) < 0.3 &&
    war(x, z) < CALM &&
    waterLevel(x, z, t.height(x, z)) === undefined &&
    homes.every((h) => Math.hypot(h.x - x, h.z - z) > FAR);
  const corner = Math.ceil((WORLD_SIZE / 2) * Math.SQRT2);
  const from = blockAt(-corner, -corner);
  const to = blockAt(corner, corner);
  for (let r = from.r; r <= to.r; r++)
    for (let b = from.b - 1; b <= to.b + 1; b++) {
      const [left, right, top, bottom] = [blockEdge(b, r), blockEdge(b + 1, r), rowEdge(r), rowEdge(r + 1)];
      const { strips, turned } = stripsIn(b, r);
      for (let k = 0; k < strips; k++) {
        const luck = (what: number): number => hash2(b * 16 + k, r, what);
        if (luck(651) > HAVE) continue;
        const [f, g] = [k / strips, (k + 1) / strips];
        const u0 = (turned ? left + (right - left) * f : left) + OFF;
        const u1 = (turned ? left + (right - left) * g : right) - OFF;
        const v0 = (turned ? top : top + (bottom - top) * f) + (turned || k === 0 ? LANE : OFF);
        const v1 = (turned ? bottom : top + (bottom - top) * g) - (turned || k === strips - 1 ? LANE : OFF);
        const middle = fromPlots((u0 + u1) / 2, (v0 + v1) / 2);
        if (plotAt(middle.x, middle.z).use !== PASTURE) continue;
        // A strip runs along its block. What is grass from one side to the other, without a gap, is theirs.
        const along = turned ? v1 - v0 : u1 - u0;
        const wide = turned ? u1 - u0 : v1 - v0;
        const rows = Math.max(1, Math.floor(along / ROW));
        let [first, long] = [0, 0];
        for (let i = 0, since = 0; i <= rows; i++) {
          const open = [0, 0.33, 0.67, 1].every((j) => {
            const [a, c] = [(i + 0.5) / rows, j];
            const p = turned
              ? fromPlots(u0 + (u1 - u0) * c, v0 + (v1 - v0) * a)
              : fromPlots(u0 + (u1 - u0) * a, v0 + (v1 - v0) * c);
            return i < rows && good(p.x, p.z);
          });
          if (open) continue;
          if (i - since > long) [first, long] = [since, i - since];
          since = i + 1;
        }
        if (long * ROW < LONG || wide < WIDE) continue;
        const [lo, hi] = [first / rows, (first + long) / rows];
        const own = turned
          ? { u0, u1, v0: v0 + (v1 - v0) * lo, v1: v0 + (v1 - v0) * hi }
          : { u0: u0 + (u1 - u0) * lo, u1: u0 + (u1 - u0) * hi, v0, v1 };
        const at = fromPlots(
          own.u0 + (own.u1 - own.u0) * (0.25 + 0.5 * luck(652)),
          own.v0 + (own.v1 - own.v0) * (0.25 + 0.5 * luck(653)),
        );
        const count = Math.round(FEW + (MANY - FEW) * luck(654) ** 1.5);
        out.push({ id: (b + 512) * 16 * 1024 + k * 1024 + r + 512, ...at, count, ...own });
      }
    }
  return out;
};

const made = new WeakMap<Terrain, Map<string, readonly Fold[]>>();
/** All flocks in the valley. `homes` are the middles of the places people live and land at. Worked out once. */
export const foldsOf = (t: Terrain, homes: readonly Spot[]): readonly Fold[] => {
  let known = made.get(t);
  if (!known) made.set(t, (known = new Map<string, readonly Fold[]>()));
  const key = homes.map((h) => `${h.x},${h.z}`).join(' ');
  let folds = known.get(key);
  if (!folds) known.set(key, (folds = share(t, homes)));
  return folds;
};

/** The nearest spot to this one that is still on their land. */
export const inFold = (f: Fold, x: number, z: number): Spot => {
  const { u, v } = toPlots(x, z);
  const [nu, nv] = [Math.min(f.u1, Math.max(f.u0, u)), Math.min(f.v1, Math.max(f.v0, v))];
  return nu === u && nv === v ? { x, z } : fromPlots(nu, nv);
};
