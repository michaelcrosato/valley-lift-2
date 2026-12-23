/** The way round things on foot. */

export interface Point {
  readonly x: number;
  readonly z: number;
}

/** A box to walk round: its middle, which way it faces, and its full width and length. */
export interface Wall extends Point {
  readonly heading: number;
  readonly wide: number;
  readonly long: number;
}

/** A wall seen from inside itself, grown by the room somebody needs beside it. */
interface Box {
  readonly x: number;
  readonly z: number;
  readonly cos: number;
  readonly sin: number;
  readonly w: number;
  readonly l: number;
}

/** Room left beside a wall, metres. */
const ROOM = 0.5;

const across = (b: Box, p: Point): number => (p.x - b.x) * b.cos + (p.z - b.z) * b.sin;
const down = (b: Box, p: Point): number => (p.z - b.z) * b.cos - (p.x - b.x) * b.sin;

/** Metres from a spot to the nearest side of a wall. Nothing or less means inside. */
export const gapTo = (w: Wall, p: Point): number => {
  const b = { x: w.x, z: w.z, cos: Math.cos(w.heading), sin: Math.sin(w.heading), w: 0, l: 0 };
  const x = Math.abs(across(b, p)) - w.wide / 2;
  const z = Math.abs(down(b, p)) - w.long / 2;
  return x > 0 && z > 0 ? Math.hypot(x, z) : Math.max(x, z);
};

/** Whether a straight line goes through the inside of a box. */
const cuts = (b: Box, from: Point, to: Point): boolean => {
  const x = across(b, from);
  const z = down(b, from);
  const dx = across(b, to) - x;
  const dz = down(b, to) - z;
  let first = 0;
  let last = 1;
  for (const [at, step, half] of [
    [x, dx, b.w],
    [z, dz, b.l],
  ] as const) {
    if (Math.abs(step) < 1e-9) {
      if (Math.abs(at) >= half) return false;
      continue;
    }
    const a = (-half - at) / step;
    const c = (half - at) / step;
    first = Math.max(first, Math.min(a, c));
    last = Math.min(last, Math.max(a, c));
  }
  return last - first > 1e-6;
};

/**
 * The shortest way from one spot to another round every wall, as the corners to walk to. The last is the end itself. A
 * wall that one of the ends is inside of is not in the way: that is somebody in a tent. When there is no way, it is a
 * straight line.
 */
export const route = (from: Point, to: Point, walls: readonly Wall[]): Point[] => {
  const boxes: Box[] = [];
  const spots: Point[] = [from, to];
  for (const w of walls) {
    const b: Box = {
      x: w.x,
      z: w.z,
      cos: Math.cos(w.heading),
      sin: Math.sin(w.heading),
      w: w.wide / 2,
      l: w.long / 2,
    };
    // Somebody already standing close to it needs no more room than they have.
    const gap = Math.min(
      ...[from, to].map((p) => Math.max(Math.abs(across(b, p)) - b.w, Math.abs(down(b, p)) - b.l)),
    );
    if (gap <= 0) continue;
    const room = Math.min(ROOM, gap * 0.98);
    boxes.push({ ...b, w: b.w + room, l: b.l + room });
    for (const [i, k] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const x = i * (b.w + room + 0.02);
      const z = k * (b.l + room + 0.02);
      spots.push({ x: b.x + x * b.cos - z * b.sin, z: b.z + x * b.sin + z * b.cos });
    }
  }
  const clear = (a: Point, b: Point): boolean => !boxes.some((q) => cuts(q, a, b));
  if (clear(from, to)) return [to];

  // The best way found so far to each corner, trying the most promising first.
  const cost = spots.map(() => Infinity);
  const via = spots.map(() => 0);
  const done = spots.map(() => false);
  const far = (a: number, b: number): number =>
    Math.hypot(spots[a]!.x - spots[b]!.x, spots[a]!.z - spots[b]!.z);
  cost[0] = 0;
  for (;;) {
    let next = -1;
    let least = Infinity;
    for (let i = 0; i < spots.length; i++) {
      const guess = cost[i]! + far(i, 1);
      if (!done[i] && guess < least) {
        least = guess;
        next = i;
      }
    }
    if (next < 0) return [to];
    if (next === 1) break;
    done[next] = true;
    for (let i = 1; i < spots.length; i++) {
      const by = cost[next]! + far(next, i);
      if (done[i] || by >= cost[i]! || !clear(spots[next]!, spots[i]!)) continue;
      cost[i] = by;
      via[i] = next;
    }
  }
  const out: Point[] = [];
  for (let i = 1; i !== 0; i = via[i]!) out.unshift(spots[i]!);
  return out;
};
