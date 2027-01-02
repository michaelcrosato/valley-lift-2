import { clamp01, hash2, smoothstep, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { tableAt, WARES, type Ware } from '../api.ts';
import { TABLE } from '../stalls.ts';

/** How many of each lie about afterwards. */
export const SPILLS: Readonly<Record<Ware, number>> = { peaches: 13, carved: 15, cloth: 6, cheese: 4 };
/** Half as thick as a tin is: so far it gets with each radian that it rolls. */
export const TIN = 0.05;
const G = 9.81;
/** How fast it leaves the table, m/s, and how long it still rolls or slides once it is down, seconds. */
const FAST = { from: 1.6, to: 4.4 } as const;
const SLIDES = { peaches: 1.5, carved: 0.3, cloth: 0.25, cheese: 0.5 } as const;
/** Cloth does not fall like a tin. */
const FLOATS = 0.3;

export interface Lies {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Which way it points, and how it has turned over on the way. */
  readonly turn: number;
  readonly over: number;
}

/** Where number `i` of them is, `since` seconds after the wind took it off its table. It is always the same one. */
export const spilled = (world: World, ware: Ware, i: number, since: number): Lies => {
  const table = tableAt(world, ware);
  const seed = 1300 + WARES.indexOf(ware);
  const [a, b, c, d] = [0, 1, 2, 3].map((k) => hash2(i, k, seed)) as [number, number, number, number];
  // The wind comes from the pad, and that is before the table: most of it goes over the far side.
  const way = table.heading + Math.PI + (a - 0.5) * 2.6;
  const fast = FAST.from + (FAST.to - FAST.from) * b;
  const along = (c - 0.5) * TABLE.wide * 0.8;
  const from = {
    x: table.x + Math.cos(table.heading) * along,
    z: table.z + Math.sin(table.heading) * along,
  };
  const ground = world.use(Ground);
  const g = ware === 'cloth' ? G * FLOATS : G;
  const up = 0.5 + d * 1.4;
  const falls = (up + Math.sqrt(up * up + 2 * g * TABLE.high)) / g;
  const t = Math.min(since, falls);
  // On the ground it loses its way bit by bit.
  const slow = clamp01((since - falls) / SLIDES[ware]);
  const far = fast * (t + 0.5 * SLIDES[ware] * slow * (2 - slow));
  const x = from.x + Math.sin(way) * far;
  const z = from.z - Math.cos(way) * far;
  const floor = ground.height(x, z);
  const air = TABLE.high + up * t - (g / 2) * t * t;
  const start = ground.height(from.x, from.z);
  const k = clamp01(t / falls);
  return {
    x,
    y: start + (floor - start) * k + Math.max(0, air),
    z,
    // A tin rolls across the way it lies.
    turn: way + (ware === 'peaches' ? 0 : a * 6),
    over: ware === 'peaches' ? far / TIN : (1 - smoothstep(0.7, 1, since / falls)) * (b - 0.5) * 7,
  };
};
