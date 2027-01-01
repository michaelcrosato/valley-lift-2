import { clamp, hash2, lerp, smoothstep } from '#kernel/index.ts';
import { inFold, type Fold } from '#world/flocks.ts';

/**
 * How a flock behaves. Each of them does a few simple things: it eats, it looks up when something is loud, it runs from
 * it, it stays near the others, and it does not walk through them. That they bunch up and turn as one comes from that.
 */
export interface Sheep {
  x: number;
  z: number;
  /** Which way it looks, clockwise from north, radians, as everywhere. */
  heading: number;
  /** m/s. */
  speed: number;
  /** Strides it has taken, for its legs. */
  way: number;
  /** 0 with its mouth in the grass, 1 with its head up. */
  head: number;
  /** 0 to 1. */
  fear: number;
  /** Where it was a step ago, and which way it looked then, for the picture. */
  px: number;
  pz: number;
  was: number;
  /** The spot it is on its way to while nothing is wrong, and when it thinks of the next. */
  gx: number;
  gz: number;
  next: number;
  /** Its own number, 0 to 1: how quick it is, how big, how dark. */
  readonly luck: number;
}
export interface Flock {
  readonly fold: Fold;
  readonly sheep: readonly Sheep[];
  /** Seconds since it is there. */
  time: number;
  /** They are running. */
  bolts: boolean;
}

/** What frightens them: where it is, and how much at a spot, 0 to 1. */
export interface Fright {
  readonly x: number;
  readonly z: number;
  readonly at: (x: number, z: number) => number;
}
/** Something round that stands in their field. */
export interface Post {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

/** With more fear than this they look up, and with more than this they run. */
const LOOKS = 0.12;
const RUNS = 0.34;
/** m/s: grazing, going back to where they were, and as fast as they can. */
const GRAZES = 0.3;
const WALKS = 1.05;
const FASTEST = 6.4;
/** Nobody comes closer to another than this, and running they would like more room. Metres. */
const APART = 0.85;
const ROOM = 1.7;
/** Seconds in which it is forgotten. */
const FORGETS = 5.5;

/** Metres in one stride at this speed: from one step of a leg to the next of the same leg. */
export const strideAt = (speed: number): number => Math.min(2.3, 0.4 + 0.42 * speed);

const TAU = Math.PI * 2;
const turn = (from: number, to: number, most: number): number => {
  const d = ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
  return from + clamp(d, -most, most);
};

/** The number `k` of what is left to chance about sheep `i` at this second of its life. The same for every game. */
const chance = (f: Fold, i: number, second: number, k: number): number =>
  hash2(f.id * 32 + i, second, 660 + k);

/** Metres from the middle of the flock within which they graze. */
export const spread = (f: Fold): number => 4 + 2.1 * Math.sqrt(f.count);

const somewhere = (f: Fold, i: number, second: number): { readonly x: number; readonly z: number } => {
  const a = chance(f, i, second, 0) * TAU;
  const r = spread(f) * Math.sqrt(chance(f, i, second, 1));
  return inFold(f, f.x + Math.sin(a) * r, f.z - Math.cos(a) * r);
};

/** A flock as one finds it: spread over the grass, and nearly all of them eating. */
export const gather = (fold: Fold): Flock => ({
  fold,
  time: 0,
  bolts: false,
  sheep: Array.from({ length: fold.count }, (_, i): Sheep => {
    const { x, z } = somewhere(fold, i, -1);
    return {
      ...{ x, z, px: x, pz: z, gx: x, gz: z },
      heading: chance(fold, i, -1, 2) * TAU,
      was: chance(fold, i, -1, 2) * TAU,
      ...{ speed: 0, way: chance(fold, i, -1, 3), head: 0, fear: 0 },
      next: 1 + 14 * chance(fold, i, -1, 4),
      luck: chance(fold, i, -1, 5),
    };
  }),
});

/** Pushes those apart that are too close to each other. */
const apart = (sheep: readonly Sheep[]): void => {
  for (const [i, s] of sheep.entries())
    for (let j = i + 1; j < sheep.length; j++) {
      const o = sheep[j]!;
      const dx = s.x - o.x;
      const dz = s.z - o.z;
      if (Math.abs(dx) >= APART || Math.abs(dz) >= APART) continue;
      const d = Math.hypot(dx, dz);
      if (d >= APART || d < 1e-6) continue;
      const k = (0.5 * (APART - d)) / d;
      s.x += dx * k;
      s.z += dz * k;
      o.x -= dx * k;
      o.z -= dz * k;
    }
};

/** A step in the life of a flock, `dt` seconds long. */
export const live = (
  flock: Flock,
  dt: number,
  fright: Fright | undefined,
  posts: readonly Post[] = [],
): void => {
  const { fold, sheep } = flock;
  flock.time += dt;
  const n = sheep.length;
  let [mx, mz, vx, vz, fear, running] = [0, 0, 0, 0, 0, 0];
  for (const s of sheep) {
    mx += s.x / n;
    mz += s.z / n;
    vx += (Math.sin(s.heading) * s.speed) / n;
    vz -= (Math.cos(s.heading) * s.speed) / n;
    fear += s.fear / n;
  }
  for (const [i, s] of sheep.entries()) {
    s.px = s.x;
    s.pz = s.z;
    s.was = s.heading;
    // They take fright from what they hear, and a little later from each other. Some are slower to than others.
    const hears = Math.max(fright?.at(s.x, s.z) ?? 0, fear > RUNS ? 0.8 * fear : 0);
    if (hears > s.fear) s.fear += (hears - s.fear) * Math.min(1, dt * lerp(5, 1.6, s.luck));
    else s.fear *= Math.exp(-dt / (FORGETS * lerp(0.7, 1.4, s.luck)));

    let [wx, wz] = [0, 0];
    let pace = 0;
    let head: number;
    if (s.fear > RUNS) {
      running++;
      head = 0.75;
      pace = lerp(2.6, FASTEST, smoothstep(RUNS, 0.85, s.fear)) * lerp(1.06, 0.92, s.luck);
      if (fright) {
        const [dx, dz] = [s.x - fright.x, s.z - fright.z];
        const d = Math.hypot(dx, dz) || 1;
        wx += dx / d;
        wz += dz / d;
      }
      // To the others, the more the further away they are, and the way they run.
      const [cx, cz] = [mx - s.x, mz - s.z];
      const c = Math.hypot(cx, cz) || 1;
      const lonely = 0.95 * smoothstep(1.2, 11, c);
      wx += (cx / c) * lonely;
      wz += (cz / c) * lonely;
      const v = Math.hypot(vx, vz);
      if (v > 0.5) {
        wx += (vx / v) * 0.7;
        wz += (vz / v) * 0.7;
      }
      for (const o of sheep) {
        const [ox, oz] = [s.x - o.x, s.z - o.z];
        const d = Math.hypot(ox, oz);
        if (o === s || d > ROOM || d < 1e-3) continue;
        const k = (1.5 * (1 - d / ROOM)) / d;
        wx += ox * k;
        wz += oz * k;
      }
      // When it is over they want to be somewhere else first, and then go home.
      s.gx = s.x;
      s.gz = s.z;
      s.next = flock.time + 5 + 9 * chance(fold, i, Math.floor(flock.time), 6);
    } else if (s.fear > LOOKS) {
      head = 1;
      if (fright && s.speed < 0.2) {
        const to = Math.atan2(fright.x - s.x, s.z - fright.z);
        s.heading = turn(s.heading, to, dt * 0.9);
      }
    } else {
      if (flock.time >= s.next) {
        const second = Math.floor(flock.time * 4);
        const to = somewhere(fold, i, second);
        const far = Math.hypot(to.x - s.x, to.z - s.z);
        // A few steps at a time, unless home is a long way off.
        const some =
          far > 2 * spread(fold) ? 1 : Math.min(1, (1 + 3.5 * chance(fold, i, second, 7)) / (far || 1));
        s.gx = s.x + (to.x - s.x) * some;
        s.gz = s.z + (to.z - s.z) * some;
        s.next = flock.time + (some === 1 ? far / WALKS : 0) + 6 + 15 * chance(fold, i, second, 8);
      }
      const [dx, dz] = [s.gx - s.x, s.gz - s.z];
      const d = Math.hypot(dx, dz);
      if (d > 0.35) {
        wx = dx / d;
        wz = dz / d;
        pace = lerp(GRAZES, WALKS, smoothstep(5, 9, d));
        head = 0.55 * smoothstep(5, 9, d);
      } else head = chance(fold, i, Math.floor(flock.time / 5), 9) > 0.93 ? 0.9 : 0;
    }

    const wants = Math.hypot(wx, wz);
    if (wants > 1e-3 && pace > 0)
      s.heading = turn(s.heading, Math.atan2(wx, -wz), dt * (pace > 2 ? 5.5 : 1.5));
    const [hx, hz] = [Math.sin(s.heading), -Math.cos(s.heading)];
    // It slows down for a sharp turn.
    const ahead = wants > 1e-3 ? Math.max(0.15, (wx * hx + wz * hz) / wants) : 0;
    s.speed += clamp(pace * ahead - s.speed, -6 * dt, (pace > 2 ? 7 : 1.5) * dt);
    s.head += clamp(head - s.head, -1.1 * dt, 3.2 * dt);
    s.x += hx * s.speed * dt;
    s.z += hz * s.speed * dt;
  }

  // Nobody stands in another, or in a trough, or past the wall. In a corner one push leads to the next.
  for (let k = 0; k < (running > 0 ? 4 : 1); k++) {
    apart(sheep);
    for (const s of sheep) {
      for (const p of posts) {
        const [dx, dz] = [s.x - p.x, s.z - p.z];
        const d = Math.hypot(dx, dz) || 1e-3;
        if (d >= p.r) continue;
        s.x = p.x + (dx / d) * p.r;
        s.z = p.z + (dz / d) * p.r;
      }
      const to = inFold(fold, s.x, s.z);
      s.x = to.x;
      s.z = to.z;
    }
  }
  for (const s of sheep) {
    // Its legs go as far as it got, not as far as it meant to.
    const went = Math.hypot(s.x - s.px, s.z - s.pz);
    s.way += went / strideAt(went / dt);
    s.speed = Math.min(s.speed, went / dt + 0.4);
  }
  // It has begun when a third of them run, and is over when nearly all of them stand.
  flock.bolts = running > n * (flock.bolts ? 0.1 : 0.33);
};

/**
 * How frightening a helicopter is at a spot: `away` metres from under it, `high` metres above the ground there, with its
 * rotor at this share of full speed. Height counts for more than distance, because what is high goes over them.
 */
export const frightens = (away: number, high: number, rotor: number): number =>
  smoothstep(160, 85, Math.hypot(away, 1.7 * high)) * smoothstep(0.35, 0.9, rotor);
