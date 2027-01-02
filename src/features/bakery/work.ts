import type { World } from '#kernel/index.ts';
import { depot } from '#features/cargo/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { asleep, findPerson, housed, type Errand, type PersonData } from '#features/people/api.ts';
import { useUp } from '#features/stock/api.ts';
import type { BakeryData } from './api.ts';
import { BAKES, BATCH, loavesOf, sells } from './oven.ts';
import {
  BAKER,
  baking,
  COUNTER,
  far,
  isAt,
  isRare,
  OVEN,
  SACK,
  SELLER,
  SELLS_AT,
  spot,
  TOWN,
  wants,
} from './town.ts';

/** Hours before the shutters open at which she sets out to do it. */
const AHEAD = 0.17;
/** She keeps them open for so many hours, whether anybody comes or not. */
const LEAST = 1;
/** He stands so far from the middle of a crate to take a sack out of it, metres, and needs so many seconds. */
const BESIDE = 0.86;
const HEAVES = 1.5;
/** How high the floor of the oven is, metres above the street. */
const HEARTH = 1.06;

/** A new batch, begun at that hour. */
export const fill = (world: World, s: BakeryData, lit: number): number => {
  const kg = useUp(world, TOWN, 'flour', BATCH);
  s.batch = { lit, kg };
  s.out = s.open = false;
  s.loaves = 0;
  s.had = [];
  return kg;
};

/** Beside a crate of flour that is still on the landing field, on his way home. */
const crate = (world: World): Errand | undefined => {
  const c = depot(world, TOWN).find((q) => q.kind === 'flour' && q.to === TOWN && 'x' in q.at);
  if (!c || !('x' in c.at)) return undefined;
  const { x, z } = c.at;
  const home = spot(world, COUNTER);
  const turn = Math.atan2(home.x - x, z - home.z);
  return {
    x: x + Math.sin(turn) * BESIDE,
    z: z - Math.cos(turn) * BESIDE,
    heading: turn + Math.PI,
  };
};

/** Where the two who work there would be, if nobody asks them for anything. */
export const shift = (world: World, s: BakeryData, p: PersonData): Errand | undefined => {
  const now = hoursAt(world);
  if (p.who === BAKER) {
    const carries = p.holds?.kind === SACK;
    if (carries || wants(world, s)) {
      // By day he does not wait for anybody to bring it to him.
      const at = carries || asleep(world, BAKER) ? undefined : crate(world);
      return { ...(at ?? spot(world, OVEN)), stays: true, wakes: true };
    }
    // While it bakes he comes out to have a look at who lands there, and goes back in.
    return s.batch && (now < s.batch.lit + BAKES + 0.1 || s.open) ? spot(world, OVEN) : undefined;
  }
  if (p.who !== SELLER || !s.batch) return undefined;
  const { from, to } = sells(s.batch.lit);
  const soon = now > from - AHEAD && now < to && !(s.out && s.loaves === 0);
  return s.open || soon ? { ...spot(world, SELLS_AT), stays: true, wakes: true } : undefined;
};

/** Once he stands beside the flour he takes a sack of it on his shoulder. */
const shoulder = (world: World, he: PersonData): void => {
  if (he.works && he.works.until <= world.time) {
    he.works = null;
    he.holds = { kind: SACK, mass: 25, fragile: 0, condition: 1, shouldered: true, own: true };
  } else if (!he.works && !he.holds) {
    const at = crate(world);
    if (at && he.way.length === 0 && far(he, at) < 0.25)
      he.works = { does: 'lift', high: 0.75, until: world.time + HEAVES };
  }
};

/** The baker's day: the fire, the bread, and the shutters. */
export const bake = (world: World, s: BakeryData): void => {
  const now = hoursAt(world);
  const he = findPerson(world, BAKER);
  if (he?.busy === null) {
    if (isAt(world, he, OVEN)) {
      if (he.holds?.kind === SACK) he.holds = null;
      if (wants(world, s)) {
        const rare = isRare(s, now);
        world.emit('bakery:lit', { kg: fill(world, s, now), rare });
      }
      // The same long handle for the wood, the embers and the bread.
      if (baking(s) || s.open) he.works = { does: 'shove', high: HEARTH, until: world.time + 1 };
      else he.works = null;
    } else {
      if (he.works?.does === 'shove') he.works = null;
      if (wants(world, s) && !housed(world, he)) shoulder(world, he);
    }
  }
  // He did not get round to it today, or it is sold.
  if (s.loaves === 0 && !baking(s) && !wants(world, s)) s.news = null;
  if (!s.batch) return;
  if (!s.out && now >= s.batch.lit + BAKES) {
    s.out = true;
    s.loaves = loavesOf(s.batch.kg);
    world.emit('bakery:ready', { loaves: s.loaves });
  }
  const { from, to } = sells(s.batch.lit);
  if (!s.open) {
    const she = findPerson(world, SELLER);
    if (s.out && s.loaves > 0 && now >= from && now < to && she && isAt(world, she, SELLS_AT)) s.open = true;
    return;
  }
  if (s.loaves > 0 && now < to && (s.line.length > 0 || now < from + LEAST)) return;
  world.emit('bakery:shut', { left: s.loaves });
  // What is left goes to the farms round about.
  s.open = false;
  s.loaves = 0;
};
