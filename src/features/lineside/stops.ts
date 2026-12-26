import { clamp, wrapAngle, type Vec3, type World } from '#kernel/index.ts';
import { RUNG } from '#world/ladder.ts';
import { pinAt, type Line, type Pole } from '#world/line.ts';
import { Ground } from '#features/ground/api.ts';
import { gapTo, ROUND, type Point, type Wall } from '#features/people/api.ts';
import { legs, Telegraph, type Leg } from '#features/telegraph/api.ts';
import { alongRoad, roadAt } from './road.ts';

/** The pole at Six Arch on the far bank, and the last one that there is wire for. */
export const FIRST = 112;
export const LAST = 45;

/** One half of the ladder, metres. The other slides out of it, and this much has to stay in. */
export const HALF = 3.6;
const KEEPS = 0.3;
/** How far its foot stands from under its top, and how high up the pole that is. */
const FOOT = 1.45;
const TOP = 6.35;
/** It stands so far beside the middle of the pole, towards the wire. */
const ASIDE = 0.2;
/** From the middle of a pole to the middle of a ladder that leans on it. */
const LEANS = 0.15;
/** Somebody on it stands so far off it, and works on what is at least this high above their feet. */
const OFF = 0.15;
const WORKS = 1.36;
/** Before the foot of it, where one stands to put it up. */
const STANDS = 0.4;
/** And so far away he comes to a halt with it on his shoulder. */
const BACK = 0.8;

/** A ladder against a pole. */
export interface Ladder {
  readonly foot: Vec3;
  readonly top: Vec3;
  readonly long: number;
  /** One metre up it, and one away from it on the side one climbs. */
  readonly up: Vec3;
  readonly out: Vec3;
  /** Which way one looks on it. */
  readonly heading: number;
  /** Where one stands to put it up, and where one comes to a halt with it. */
  readonly stand: Point;
  readonly back: Point;
  /** The insulator, and how far up it one climbs to work on that: whole rungs. */
  readonly pin: Vec3;
  readonly most: number;
}

/** Everything there is to know about the work at one pole. */
export interface Stop {
  readonly pole: number;
  readonly leg: Leg | undefined;
  /** Where the cart waits: metres out along the road, and to the right of its middle. */
  readonly s: number;
  readonly off: number;
  readonly ladder: Ladder;
}

/** What people walk round between two spots, trees included. */
export const walls = (world: World, from: Point, to: Point): Wall[] => [
  ...[...world.content(ROUND).values()].flatMap((find) => find(world, from, to)),
];
/** Trunks close to the way. */
export const trunks = (world: World, from: Point, to: Point): Wall[] => {
  const [x, z] = [(from.x + to.x) / 2, (from.z + to.z) / 2];
  const reach = Math.hypot(to.x - from.x, to.z - from.z) / 2 + 3;
  return world
    .use(Ground)
    .trees(x, z, reach)
    .map((t) => ({ x: t.x, z: t.z, heading: 0, wide: 2 * t.trunk, long: 2 * t.trunk }));
};

/** The ladder on one side of a pole: 1 is along the line the way its arm looks, -1 the other. */
const ladderOn = (world: World, p: Pole, k: number, side: -1 | 1): Ladder => {
  const ground = world.use(Ground);
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)];
  const [dx, dz] = [s * side, c * side];
  const pin = pinAt(p, k);
  const aside = ASIDE * Math.sign((pin.x - p.x) * c - (pin.z - p.z) * s);
  const upright = Math.sqrt(1 - p.leanX ** 2 - p.leanZ ** 2);
  const against = (high: number): Vec3 => ({
    x: p.x + p.leanX * high + c * aside + dx * LEANS,
    y: p.y + upright * high,
    z: p.z + p.leanZ * high - s * aside + dz * LEANS,
  });
  const under = against(TOP);
  const foot = { x: under.x + dx * FOOT, y: 0, z: under.z + dz * FOOT };
  foot.y = ground.height(foot.x, foot.z);
  // On a slope it does not get as far up.
  const most = 2 * HALF - KEEPS;
  const high = Math.min(TOP, (foot.y - p.y + Math.sqrt(most ** 2 - FOOT ** 2)) / upright);
  const top = against(high);
  const [ux, uy, uz] = [top.x - foot.x, top.y - foot.y, top.z - foot.z];
  const long = Math.hypot(ux, uy, uz);
  const up = { x: ux / long, y: uy / long, z: uz / long };
  const flat = Math.hypot(ux, uz);
  const out = {
    x: ((-ux / flat) * uy) / long,
    y: flat / long,
    z: ((-uz / flat) * uy) / long,
  };
  return {
    ...{ foot, top, long, up, out, pin },
    heading: Math.atan2(-dx, dz),
    stand: { x: foot.x + dx * STANDS, z: foot.z + dz * STANDS },
    back: { x: foot.x + dx * BACK, z: foot.z + dz * BACK },
    most: RUNG * Math.floor(Math.min((pin.y - WORKS - foot.y - out.y * OFF) / up.y, long - 0.5) / RUNG),
  };
};

/** Where somebody's feet are who is this far up it. */
export const onLadder = ({ foot, up, out }: Ladder, far: number): Vec3 => ({
  x: foot.x + up.x * far + out.x * OFF,
  y: foot.y + up.y * far + out.y * OFF,
  z: foot.z + up.z * far + out.z * OFF,
});
/** Which way they turn to have the insulator before them. */
export const toPin = (l: Ladder): number => {
  const at = onLadder(l, l.most);
  const h = Math.atan2(l.pin.x - at.x, at.z - l.pin.z);
  // Nobody turns their back to the pole.
  return l.heading + clamp(wrapAngle(h - l.heading), -0.7, 0.7);
};

/** How bad a side of a pole is to put a ladder on. */
const cost = (world: World, p: Pole, l: Ladder, side: -1 | 1, near: Point): number => {
  const ground = world.use(Ground);
  const about = [...walls(world, l.stand, p), ...trunks(world, l.stand, p)];
  const gap = Math.min(3, ...about.map((w) => Math.min(gapTo(w, l.stand), gapTo(w, l.foot))));
  const level = Math.abs(l.foot.y - p.y) + Math.abs(ground.height(l.stand.x, l.stand.z) - l.foot.y);
  // Better under a pole that leans than on its back.
  const lean = (p.leanX * -Math.sin(l.heading) + p.leanZ * Math.cos(l.heading)) * 6;
  const far = Math.hypot(l.stand.x - near.x, l.stand.z - near.z);
  const short = Math.max(0, l.pin.y - onLadder(l, l.most).y - WORKS - RUNG);
  // The arm is on the front of the pole.
  const back = side === 1 ? 0 : 0.9;
  return level * 1.5 - lean + (gap < 0.45 ? 6 : 0) + 0.08 * far + short * 12 + back;
};

const CART = { off: 1.35, wide: 1.1 } as const;

const plan = (world: World, line: Line, pole: number, leg: Leg | undefined, pin: number): Stop => {
  const p = line.poles[pole]!;
  const at = alongRoad(p);
  const side = Math.sign(at.off) || 1;
  const near = roadAt(at.s, side * CART.off);
  const [a, b] = ([-1, 1] as const).map((s) => ladderOn(world, p, pin, s)) as [Ladder, Ladder];
  const ladder = cost(world, p, a, -1, near) < cost(world, p, b, 1, near) ? a : b;
  // Beside the cart, where there is the shortest clear way across.
  let best = { s: at.s, off: side * CART.off };
  let least = Infinity;
  for (let d = 0; d <= 12; d += 1)
    for (const s of [at.s - d, at.s + d]) {
      if (s < 0) continue;
      const cart = roadAt(s, side * CART.off);
      const from = roadAt(s, side * (CART.off + CART.wide));
      const { stand } = ladder;
      const long = Math.hypot(stand.x - from.x, stand.z - from.z);
      let bad = long + 0.05 * d;
      for (const w of [...walls(world, from, stand), ...trunks(world, from, stand)])
        for (let k = 0; k <= 1; k += 0.1) {
          const q = { x: from.x + (stand.x - from.x) * k, z: from.z + (stand.z - from.z) * k };
          if (gapTo(w, q) < 0.5) bad += 1.5;
        }
      if (Math.hypot(cart.x - stand.x, cart.z - stand.z) < 2.6) bad += 20;
      if (bad < least) [best, least] = [{ s, off: side * CART.off }, bad];
    }
  return { pole, leg, ...best, ladder };
};

interface Plan {
  readonly pin: number;
  readonly legs: readonly Leg[];
  readonly stops: Map<number, Stop>;
}
const plans = new WeakMap<Line, Plan>();
/** Which wire he takes: the one of the two in the middle that is still up on most of the way. */
const planOf = (world: World): Plan => {
  const { line } = world.use(Telegraph);
  let p = plans.get(line);
  if (!p) {
    const [one, two] = [1, 2].map((pin) => ({ pin, legs: legs(line, FIRST, LAST, pin), stops: new Map() }));
    const up = ({ legs }: Plan): number => legs.filter((l) => line.spans[l.span]!.up & (1 << l.wire)).length;
    p = up(one!) >= up(two!) ? one! : two!;
    plans.set(line, p);
  }
  return p;
};
/** The way out along the poles, from each to the next. */
export const wayOut = (world: World): readonly Leg[] => planOf(world).legs;
/** On which insulator of the first pole the wire from the bridge ends. */
export const firstPin = (world: World): number => planOf(world).pin;

export const stopAt = (world: World, pole: number): Stop => {
  const p = planOf(world);
  let stop = p.stops.get(pole);
  if (!stop) {
    const leg = p.legs.find((l) => l.pole === pole);
    stop = plan(world, world.use(Telegraph).line, pole, leg, leg?.pin ?? p.pin);
    p.stops.set(pole, stop);
  }
  return stop;
};
