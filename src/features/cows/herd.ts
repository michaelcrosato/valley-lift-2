import { clamp, hash2, lerp, smoothstep, TAU, wrapAngle } from '#kernel/index.ts';

/**
 * What cows do all day: they eat, they stand and chew, they lie down, and now and then they walk to where the grass is
 * better. A helicopter is worth a long look. If it comes too close they go elsewhere, but nobody has ever seen them run.
 */
export interface Beast {
  x: number;
  z: number;
  /** Compass radians. */
  heading: number;
  /** m/s, and strides taken. */
  speed: number;
  way: number;
  /** 0 with her mouth in the grass, 1 with her head up. */
  head: number;
  /** 1 once she lies. */
  lies: number;
  /** How far she looks to the side, radians, clockwise from where she stands. */
  looks: number;
  /** All of that a step ago, for the picture. */
  was: {
    readonly x: number;
    readonly z: number;
    readonly heading: number;
    readonly head: number;
    readonly lies: number;
    readonly looks: number;
  };
  /** What she has in mind, where, and when she thinks of something else. */
  does: 'eats' | 'chews' | 'rests' | 'goes';
  gx: number;
  gz: number;
  next: number;
  /** Where she has to go first, one place after the other, before she does what she likes. */
  readonly round: { readonly x: number; readonly z: number }[];
  /** Her own number, for what is left to chance. */
  readonly seed: number;
}
/** Where they are at home at the moment, and what stands about there. */
export interface Meadow {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly posts: readonly Post[];
  /** How many of them would rather lie down at this hour, 0 to 1. */
  readonly rest: number;
}
/** Something round that they walk round. */
export interface Post {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}
/** A helicopter with its rotor turning, so many metres above the grass there. */
export interface Din {
  readonly x: number;
  readonly z: number;
  readonly high: number;
}

/** m/s: with her nose in the grass, to where she wants to be, and away from something. */
const GRAZES = 0.22;
const WALKS = 0.95;
const LEAVES = 1.9;
/** From so far off she looks at it, and from so near she goes. Metres, and height counts for more. */
const SEES = 190;
const MINDS = 42;
/** Nobody stands closer to another than this. */
const APART = 2.7;
/** Radians to either side that a neck goes, and how fast. */
const NECK = 1.15;
const TURNS = 1.2;
/** Seconds to lie down, and to get up again. */
const DOWN = 3;

/** Metres in one stride at this speed. */
export const strideAt = (speed: number): number => Math.min(1.75, 0.55 + 0.72 * speed);

const chance = (b: Beast, time: number, k: number): number => hash2(b.seed, Math.floor(time * 4), 690 + k);

const photo = ({ x, z, heading, head, lies, looks }: Omit<Beast, 'was'>): Beast['was'] => ({
  ...{ x, z, heading, head, lies, looks },
});
/** A cow who has just turned up there. */
export const arrives = (seed: number, x: number, z: number, heading: number, time: number): Beast => {
  const b = {
    ...{ x, z, heading, speed: 0, way: 0, head: 1, lies: 0, looks: 0 },
    ...{ does: 'chews' as const, gx: x, gz: z, next: time + 9, round: [], seed },
  };
  return { ...b, was: photo(b) };
};
/** And one who has been there all the time. */
export const settled = (seed: number, m: Meadow, time: number): Beast => {
  const a = TAU * hash2(seed, 1, 689);
  const r = m.r * Math.sqrt(0.1 + 0.9 * hash2(seed, 2, 689));
  const rests = hash2(seed, 4, 689) < m.rest;
  const b = arrives(seed, m.x + Math.sin(a) * r, m.z - Math.cos(a) * r, TAU * hash2(seed, 3, 689), time);
  return {
    ...b,
    ...(rests ? { does: 'rests', lies: 1 } : { does: 'eats', head: 0 }),
    next: time + 4 + 20 * hash2(seed, 5, 689),
  };
};

/** What next? */
const thinks = (b: Beast, m: Meadow, time: number): void => {
  const [first] = b.round;
  if (first) {
    Object.assign(b, { does: 'goes', gx: first.x, gz: first.z, next: time + 150 });
    return;
  }
  const away = Math.hypot(b.x - m.x, b.z - m.z);
  if (away > m.r) {
    const a = TAU * chance(b, time, 0);
    const r = m.r * 0.8 * Math.sqrt(chance(b, time, 1));
    Object.assign(b, {
      does: 'goes',
      gx: m.x + Math.sin(a) * r,
      gz: m.z - Math.cos(a) * r,
      next: time + 150,
    });
    return;
  }
  const luck = chance(b, time, 2);
  if (luck < m.rest * (b.does === 'rests' ? 0.97 : 0.7)) {
    Object.assign(b, { does: 'rests', next: time + 50 + 90 * chance(b, time, 3) });
    return;
  }
  if (chance(b, time, 4) < 0.18) {
    Object.assign(b, { does: 'chews', next: time + 8 + 14 * chance(b, time, 3) });
    return;
  }
  // A few steps further on, and not back the way she came.
  const a = b.heading + 1.9 * (chance(b, time, 5) - 0.5);
  const far = 0.8 + 3 * chance(b, time, 6);
  Object.assign(b, {
    ...{ does: 'eats', gx: b.x + Math.sin(a) * far, gz: b.z - Math.cos(a) * far },
    next: time + 7 + 16 * chance(b, time, 3),
  });
};

const apart = (b: Beast, others: readonly Beast[], posts: readonly Post[]): void => {
  for (const o of others) {
    const d = Math.hypot(b.x - o.x, b.z - o.z) || 1e-3;
    if (o === b || d >= APART) continue;
    // Whoever lies stays where she is.
    const k = ((o.lies > 0.5 ? 1 : 0.5) * (APART - d)) / d;
    if (b.lies > 0.5) continue;
    b.x += (b.x - o.x) * k;
    b.z += (b.z - o.z) * k;
  }
  for (const p of posts) {
    const d = Math.hypot(b.x - p.x, b.z - p.z) || 1e-3;
    if (d >= p.r) continue;
    b.x = p.x + ((b.x - p.x) / d) * p.r;
    b.z = p.z + ((b.z - p.z) / d) * p.r;
  }
};

/** `dt` seconds in the life of those who share a meadow. */
export const live = (
  cows: readonly Beast[],
  m: Meadow,
  dt: number,
  time: number,
  din: Din | undefined,
): void => {
  for (const b of cows) {
    b.was = photo(b);
    const near = din ? Math.hypot(din.x - b.x, din.z - b.z, 1.5 * din.high) : Infinity;
    if (time >= b.next) thinks(b, m, time);

    let [wx, wz, pace, head] = [0, 0, 0, 1];
    let up = b.does !== 'rests';
    if (din && near < MINDS) {
      // Away from it, and along the edge of the meadow rather than over it.
      up = true;
      const [dx, dz] = [b.x - din.x, b.z - din.z];
      const d = Math.hypot(dx, dz) || 1;
      const out = Math.hypot(b.x - m.x, b.z - m.z);
      const back = smoothstep(m.r * 0.85, m.r * 1.15, out) * 1.1;
      wx = dx / d - ((b.x - m.x) / (out || 1)) * back;
      wz = dz / d - ((b.z - m.z) / (out || 1)) * back;
      pace =
        lerp(WALKS, LEAVES, smoothstep(MINDS, MINDS * 0.4, near)) * Math.min(1, Math.hypot(wx, wz) * 1.6);
      b.does = 'chews';
      b.next = Math.max(b.next, time + 4);
    } else if (near < SEES && b.does !== 'goes') {
      // That is worth a look, for as long as it is there.
      head = b.lies > 0.5 || chance({ ...b, seed: b.seed + 40 }, time / 9, 7) < 0.8 ? 1 : 0;
    } else if (b.does === 'eats' || b.does === 'goes') {
      const [dx, dz] = [b.gx - b.x, b.gz - b.z];
      const d = Math.hypot(dx, dz);
      const goes = b.does === 'goes';
      head = goes ? 0.72 : 0;
      if (d > (goes ? 0.9 : 0.3)) [wx, wz, pace] = [dx / d, dz / d, goes ? WALKS : GRAZES];
      else if (goes) {
        b.round.shift();
        b.next = time;
      }
    }
    b.lies = clamp(b.lies + ((up ? -1 : 1) * dt) / DOWN, 0, 1);
    if (b.lies > 0.02) pace = 0;

    const wants = Math.hypot(wx, wz);
    if (wants > 1e-3 && pace > 0) {
      const d = wrapAngle(Math.atan2(wx, -wz) - b.heading);
      b.heading = wrapAngle(b.heading + clamp(d, -dt * 1.1, dt * 1.1));
      pace *= Math.max(0.12, Math.cos(d));
    }
    b.speed += clamp(pace - b.speed, -2.5 * dt, 1.2 * dt);
    b.head += clamp(head - b.head, -0.7 * dt, 1.4 * dt);
    const to = din && near < SEES ? wrapAngle(Math.atan2(din.x - b.x, b.z - din.z) - b.heading) : 0;
    b.looks += clamp(clamp(to, -NECK, NECK) * b.head - b.looks, -TURNS * dt, TURNS * dt);
    b.x += Math.sin(b.heading) * b.speed * dt;
    b.z -= Math.cos(b.heading) * b.speed * dt;
  }
  for (const b of cows) {
    apart(b, cows, m.posts);
    const went = Math.hypot(b.x - b.was.x, b.z - b.was.z);
    b.way += went / strideAt(went / dt);
  }
};
