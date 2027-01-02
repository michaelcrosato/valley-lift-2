import { hash2 } from '#kernel/index.ts';
import { war } from './front.ts';
import { ROAD, WORLD_SIZE } from './layout.ts';
import { deckAt, samplePath } from './path.ts';
import { fromSite, type Site } from './site.ts';
import { TREES, type Terrain } from './terrain.ts';

/**
 * The telegraph: a row of poles beside the valley road with four copper wires, and a branch into each place that has one.
 * It has been dead for four years. Near the front most of it is down. Where it still stands, the wires are as thin as
 * they ever were.
 *
 * Like the trees and the fields it follows from the road and the land, so the picture, the collisions and the tests agree.
 */
export interface Pole {
  readonly x: number;
  /** Height of the ground it stands on. */
  readonly y: number;
  readonly z: number;
  /** Turned about the vertical like everything in three.js: the arm that carries the wires lies along its own x. */
  readonly turn: number;
  /** How far its top has moved for each metre of its height. */
  readonly leanX: number;
  readonly leanZ: number;
  /** Snapped off, with its top in the grass. */
  readonly broken: boolean;
  /** A number of its own from 0 to 1. */
  readonly luck: number;
}

/** From one pole to the next. */
export interface Span {
  readonly from: number;
  readonly to: number;
  /** Metres the wires hang through in the middle. */
  readonly sag: number;
  /** One bit for each wire that is still up. */
  readonly up: number;
  /** One bit for each that has come down, but still hangs from the first or from the second of its poles. */
  readonly hangs: readonly [number, number];
}

export interface Line {
  readonly poles: readonly Pole[];
  readonly spans: readonly Span[];
}

export const WIRES = 4;
/** Where the insulators sit on a pole, in its own axes. */
export const PINS = [-0.84, -0.46, 0.46, 0.84] as const;
export const PIN_HEIGHT = 7.02;
/** The arm is bolted to the front of the pole. */
const FRONT = 0.115;
/** Metres from the middle of the road to the poles. That is outside the poplars. On a ledge they crowd the road. */
export const LINE_OFF = 11.5;
export const LINE_NEAR = 4.3;
/** No branch grows this close to the wires. Somebody used to see to that. */
export const LINE_CLEAR = 1.9;
/** Least height of a wire over the ground: a loaded hay cart. */
const LEAST = 4.6;
const STEP = 46;
const SHORT = 20;
/** Beyond this there is nothing but the edge of the map. */
const EDGE = WORLD_SIZE / 2 - 60;

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Turns a pole so that its arm lies across this direction. */
const across = (dx: number, dz: number): number => Math.atan2(dx, dz);

/** Where one insulator is: the wire starts here. */
export const pinAt = (p: Pole, k: number): { x: number; y: number; z: number } => {
  const off = PINS[k]!;
  const c = Math.cos(p.turn);
  const s = Math.sin(p.turn);
  const up = Math.sqrt(1 - p.leanX ** 2 - p.leanZ ** 2);
  // The arm leans with the pole, so one end of it is higher.
  const arm = -(c * p.leanX - s * p.leanZ) / up;
  const front = -(s * p.leanX + c * p.leanZ) / up;
  return {
    x: p.x + c * off + s * FRONT + p.leanX * PIN_HEIGHT,
    y: p.y + arm * off + front * FRONT + up * PIN_HEIGHT,
    z: p.z - s * off + c * FRONT + p.leanZ * PIN_HEIGHT,
  };
};

/** The two ends of a wire. On the second pole the insulators are counted so that no two wires ever cross. */
export const endsOf = (
  line: Line,
  s: Span,
  k: number,
): [ReturnType<typeof pinAt>, ReturnType<typeof pinAt>] => {
  const a = line.poles[s.from]!;
  const b = line.poles[s.to]!;
  const same = Math.cos(a.turn - b.turn) >= 0;
  return [pinAt(a, k), pinAt(b, same ? k : WIRES - 1 - k)];
};

/** Metres a wire hangs through. No two are pulled quite alike. */
export const sagOf = (s: Span, k: number): number => s.sag * (0.86 + 0.28 * hash2(s.from, k, 651));

/** Where the road is, `s` metres along it, which way it goes, and from where to where it is on a bridge. */
const walker = (): {
  long: number;
  at: (s: number) => { x: number; z: number; dx: number; dz: number };
  bridges: readonly { readonly from: number; readonly to: number }[];
} => {
  const road = samplePath(
    ROAD.points.map(([x = 0, z = 0]) => ({ x, z })),
    6,
  );
  const bridges: { from: number; to: number }[] = [];
  for (const [i, p] of road.entries()) {
    if (deckAt(ROAD.points, p.t) === undefined) continue;
    const last = bridges.at(-1);
    if (last && last.to === road[i - 1]?.s) last.to = p.s;
    else bridges.push({ from: p.s, to: p.s });
  }
  return {
    long: road.at(-1)!.s,
    bridges,
    at(s) {
      let lo = 0;
      let hi = road.length - 2;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (road[mid]!.s <= s) lo = mid;
        else hi = mid - 1;
      }
      const a = road[lo]!;
      const b = road[lo + 1]!;
      const f = (s - a.s) / (b.s - a.s || 1);
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return {
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        dx: (b.x - a.x) / long,
        dz: (b.z - a.z) / long,
      };
    },
  };
};

/** How a pole has stood up to four years without anybody. */
const wear = (x: number, z: number, i: number): { broken: boolean; leanX: number; leanZ: number } => {
  const w = war(x, z);
  const lean =
    0.004 +
    0.026 * hash2(i, 5, 652) +
    (hash2(i, 0, 652) < 0.13 + 0.5 * w ? 0.04 + 0.17 * hash2(i, 1, 652) ** 2 : 0);
  const a = hash2(i, 2, 652) * Math.PI * 2;
  return {
    broken: hash2(i, 3, 652) < 0.015 + 0.55 * w * w,
    leanX: Math.sin(a) * lean,
    leanZ: Math.cos(a) * lean,
  };
};

const lay = (t: Terrain, sites: readonly Site[]): Line => {
  const poles: Pole[] = [];
  const spans: Span[] = [];
  const road = walker();
  const beside = (s: number, side: number, off = LINE_OFF): Spot => {
    const p = road.at(s);
    return { x: p.x - p.dz * side * off, z: p.z + p.dx * side * off };
  };
  /** How much higher or lower than the road a pole would stand there. */
  const step = (s: number, q: Spot): number => {
    const p = road.at(s);
    return Math.abs(t.height(q.x, q.z) - t.height(p.x, p.z));
  };
  const spotAt = (s: number, side: number): Spot => {
    let off = LINE_OFF;
    while (off > LINE_NEAR && step(s, beside(s, side, off)) > 3) off = Math.max(LINE_NEAR, off - 1.2);
    return beside(s, side, off);
  };

  /** Lowest a wire comes over the ground between two spots. */
  const clearance = (a: Spot, b: Spot): number => {
    const ya = t.height(a.x, a.z) + PIN_HEIGHT;
    const yb = t.height(b.x, b.z) + PIN_HEIGHT;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    let least = Infinity;
    for (let k = 1; k < 8; k++) {
      const f = k / 8;
      const sag = 4 * 0.017 * long * f * (1 - f);
      const y = ya + (yb - ya) * f - sag;
      least = Math.min(least, y - t.height(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f));
    }
    return least;
  };

  // The side of the road that is flatter and has fewer trees on it, chosen anew every half kilometre or so.
  const STRETCH = 560;
  const sides: number[] = [];
  for (let n = 0; n * STRETCH < road.long; n++) {
    const cost = [-1, 1].map((side) => {
      let sum = side === (sides[n - 1] ?? side) ? 0 : 6;
      for (let s = n * STRETCH; s < (n + 1) * STRETCH; s += 40) {
        const q = beside(s, side);
        sum += step(s, q) + 3 * t.mask(TREES, q.x, q.z);
      }
      return sum;
    });
    sides.push(cost[0]! < cost[1]! ? -1 : 1);
  }

  /** Poles stay out of the middle of any place. The branches lead there. */
  const inside = (p: Spot): boolean =>
    sites.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < (s.level?.radius ?? 34) + 8);

  // ---- where they stand
  const spots: (Spot & { readonly gap: boolean })[] = [];
  const side = (s: number): number => sides[Math.min(sides.length - 1, Math.floor(s / STRETCH))]!;
  const stand = (here: Spot, gap = false): void => {
    if (Math.max(Math.abs(here.x), Math.abs(here.z)) >= EDGE || inside(here)) return;
    const last = spots.at(-1);
    spots.push({
      ...here,
      gap: gap || !last || Math.hypot(last.x - here.x, last.z - here.z) > STEP * 1.5,
    });
  };
  /** At either end of a bridge one stands on whichever side there is more ground. */
  const firm = (s: number): Spot => {
    const p = road.at(s);
    const room = (q: Spot): number => Math.hypot(q.x - p.x, q.z - p.z);
    const [a, b] = [spotAt(s, -1), spotAt(s, 1)] as const;
    return room(a) > room(b) ? a : b;
  };
  /** How far on the next one stands: as far as the wires allow, or where they hang least low. */
  const next = (s: number, here: Spot): number => {
    let best = { far: 0, clear: -Infinity };
    for (let far = STEP - 6 * hash2(Math.round(s), 0, 653); far > SHORT - 4; far -= 4) {
      const clear = clearance(here, spotAt(s + far, side(s + far)));
      if (clear >= LEAST) return far;
      if (clear > best.clear) best = { far, clear };
    }
    return best.far;
  };
  for (const [k, from] of [0, ...road.bridges.map((b) => b.to + 1)].entries()) {
    const bridge = road.bridges[k];
    const to = bridge ? bridge.from - 1 : road.long;
    for (let s = from; s < to;) {
      const here = k > 0 && s === from ? firm(s) : spotAt(s, side(s));
      stand(here, k > 0 && s === from);
      const far = next(s, here);
      const left = to - s;
      s += bridge && left < far * 1.5 ? (left > far ? left / 2 : left) : far;
    }
    if (bridge) stand(firm(to));
  }

  const put = (at: Spot, dx: number, dz: number, i: number, stay = false): number => {
    const { broken, leanX, leanZ } = wear(at.x, at.z, i);
    poles.push({
      x: at.x,
      y: t.height(at.x, at.z),
      z: at.z,
      turn: across(dx, dz),
      leanX: stay ? leanX * 0.3 : leanX,
      leanZ: stay ? leanZ * 0.3 : leanZ,
      broken: broken && !stay,
      luck: hash2(i, 4, 652),
    });
    return poles.length - 1;
  };

  /** Strings the wires, or what is left of them. */
  const string = (from: number, to: number, kept = false): void => {
    const a = poles[from]!;
    const b = poles[to]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const w = kept ? 0 : war((a.x + b.x) / 2, (a.z + b.z) / 2);
    const cut = a.broken || b.broken || hash2(from, to, 654) < 0.03 + 0.75 * w * w;
    let up = 0;
    const hangs: [number, number] = [0, 0];
    for (let k = 0; k < WIRES; k++) {
      if (!cut && hash2(from, k, 655) > 0.035 + 0.5 * w) up |= 1 << k;
      else {
        // Somebody has carried most of the copper away.
        if (!a.broken && hash2(from, k, 656) < 0.4) hangs[0] |= 1 << k;
        if (!b.broken && hash2(from, k, 657) < 0.4) hangs[1] |= 1 << k;
      }
    }
    spans.push({ from, to, sag: long * (0.0145 + 0.005 * hash2(from, to, 658)), up, hangs });
  };

  for (const [i, p] of spots.entries()) {
    const a = p.gap ? p : spots[i - 1]!;
    const b = !spots[i + 1] || spots[i + 1]!.gap ? p : spots[i + 1]!;
    put(p, b.x - a.x, b.z - a.z, i);
    if (!p.gap) string(i - 1, i);
  }

  // ---- a branch into each place that has one
  for (const site of sites) {
    if (!site.line) continue;
    const way = site.line.map(([x = 0, z = 0]) => fromSite(site, x, z));
    const [first] = way;
    if (!first) continue;
    let root = 0;
    for (const [i] of spots.entries())
      if (
        Math.hypot(poles[i]!.x - first.x, poles[i]!.z - first.z) <
        Math.hypot(poles[root]!.x - first.x, poles[root]!.z - first.z)
      )
        root = i;
    let last = root;
    for (const [k, p] of way.entries()) {
      const a = k === 0 ? poles[root]! : way[k - 1]!;
      const b = way[k + 1] ?? p;
      const now = put(p, b.x - a.x, b.z - a.z, 5000 + Math.round(site.x) + k, true);
      string(last, now, true);
      last = now;
    }
  }
  return { poles, spans };
};

const made = new WeakMap<Terrain, Map<string, Line>>();
/** The telegraph of this land and these places. Worked out once. */
export const lineOf = (t: Terrain, sites: readonly Site[] = []): Line => {
  let lines = made.get(t);
  if (!lines) made.set(t, (lines = new Map<string, Line>()));
  const key = JSON.stringify(sites.map((s) => [s.x, s.z, s.heading, s.level?.radius, s.line]));
  let l = lines.get(key);
  if (!l) lines.set(key, (l = lay(t, sites)));
  return l;
};

/** Side of the squares in which the stretches are looked up, and how far around a stretch anybody asks about it. */
const CELL = 64;
const NEAR = 9;
const cellOf = (x: number, z: number): number =>
  Math.floor((z + WORLD_SIZE / 2) / CELL) * 4096 + Math.floor((x + WORLD_SIZE / 2) / CELL);
const cells = new WeakMap<Line, Map<number, Span[]>>();

/** Metres from a spot to the line beside the road, seen from above. Anything over 9 may come back as Infinity. */
export const underLine = (t: Terrain, x: number, z: number): number => {
  const line = lineOf(t);
  let map = cells.get(line);
  if (!map) {
    cells.set(line, (map = new Map<number, Span[]>()));
    for (const s of line.spans) {
      const a = line.poles[s.from]!;
      const b = line.poles[s.to]!;
      for (let v = Math.min(a.z, b.z) - NEAR; v < Math.max(a.z, b.z) + NEAR + CELL; v += CELL)
        for (let u = Math.min(a.x, b.x) - NEAR; u < Math.max(a.x, b.x) + NEAR + CELL; u += CELL) {
          const key = cellOf(Math.min(u, Math.max(a.x, b.x) + NEAR), Math.min(v, Math.max(a.z, b.z) + NEAR));
          const here = map.get(key);
          if (!here) map.set(key, [s]);
          else if (!here.includes(s)) here.push(s);
        }
    }
  }
  let best = Infinity;
  for (const s of map.get(cellOf(x, z)) ?? []) {
    const a = line.poles[s.from]!;
    const b = line.poles[s.to]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * f, z - a.z - dz * f));
  }
  return best;
};
