import { clamp, TAU, type GameEvents, type World } from '#kernel/index.ts';
import { Hold } from '#features/cargo/api.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { Stains, type Stain } from './api.ts';
import { HOLDS, paintIn, vessel } from './dyes.ts';

/** Square metres of floor for each litre. It is thick, and lies two millimetres high. */
const SPREADS = 0.5;
/** Of the floor of a Heron, metres: to either side, and from the back of the seats to the wall behind the bench. */
const FLOOR = { wide: 0.96, from: -1.7, to: 1.15 } as const;
/** No puddle is wider than that from its middle, and its furthest drop is so many times as far out. */
const WIDEST = 0.5;
const DROPS = 1.8;
/** No more of them lie there than can be drawn. */
export const MANY = 14;
/** So near to each other two of the same colour are one. */
const ONE = 0.3;

const area = ({ r }: Stain): number => r * r;
/** They run into each other. The middle moves towards the bigger one. */
const joined = (a: Stain, b: Stain): Stain => {
  const k = area(b) / (area(a) + area(b));
  return {
    ...a,
    x: a.x + (b.x - a.x) * k,
    z: a.z + (b.z - a.z) * k,
    r: Math.min(WIDEST, Math.sqrt(area(a) + area(b))),
  };
};

/** What goes over the rim of a tub lies on the floor on that side of it, and stays there. */
export const spills = (world: World, { craft, crate, lost }: GameEvents['cargo:spilt']): void => {
  const c = world.get(craft, Hold)?.crates.find((q) => q.id === crate);
  const paint = c && paintIn(c.kind);
  const airframe = world.get(craft, Craft)?.airframe;
  if (!paint || !('slot' in c.at) || airframe === undefined) return;
  const slot = world.define(AIRFRAMES, airframe).cabin?.slots[c.at.slot];
  if (!slot) return;
  const r = Math.min(WIDEST, Math.sqrt((lost * HOLDS * SPREADS) / Math.PI));
  const { x = 0, z = 0 } = c.wave ?? {};
  const far = (vessel(paint).half + 0.5 * r) / Math.max(1e-6, Math.hypot(x, z));
  const all = r * DROPS;
  const wide = Math.max(0, FLOOR.wide - all);
  const next: Stain = {
    paint,
    x: clamp(slot.x + x * far, -wide, wide),
    z: clamp(slot.z + z * far, FLOOR.from + all, FLOOR.to - all),
    r,
    turn: world.rng('paint').next() * TAU,
  };
  const stains = world.get(craft, Stains) ?? world.add(craft, Stains, { list: [] });
  const away = (s: Stain): number => (s.paint === paint ? Math.hypot(s.x - next.x, s.z - next.z) : Infinity);
  const nearest = stains.list.reduce((i, s, j) => (away(s) < away(stains.list[i]!) ? j : i), 0);
  const other = stains.list[nearest];
  if (other && away(other) < (stains.list.length < MANY ? ONE : Infinity))
    stains.list[nearest] = joined(other, next);
  else {
    // The oldest has been walked off by now.
    if (stains.list.length >= MANY) stains.list.shift();
    stains.list.push(next);
  }
};
