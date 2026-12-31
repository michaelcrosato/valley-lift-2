import { clamp01, lerp, quatToHeading, type World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { hourOf } from '#features/clock/api.ts';
import { Slung } from '#features/hook/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { engage, findPerson, letGo, WALK, type PersonData, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, playerAt, standAt } from '#features/places/api.ts';
import { spareTop, TABLE as SPOT, topAway, topOff } from '#features/wire/api.ts';
import { Table, type Crates, type Hers, type Post, type TableData } from './api.ts';
import { broken, FOOT } from './load.ts';
import { brings, BY, far, goes, noTable, put } from './porter.ts';

export const SHE = 'dagny';
/** Whatever stands so near to the camp is Dagny's business. */
const CAMP = 45;
/** Metres from which nobody sees how two crates become a bench. */
const UNSEEN = 250;
/** Seconds that it has to stand there without a hook, and how far off you have to be if you are still in the air. */
const RESTS = 1.2;
const CLEAR = 14;

/** What a crate is, seen from the front: how wide, how high and how deep. As assets/blender/furniture.py has it. */
export const CRATE = { wide: 0.62, high: 0.7, deep: 0.4 } as const;
/** From the middle of the table to the bench: to the front of it, to where one sits, and to its back. */
const BENCH = { front: 0.9, seat: 1.1, back: 0.9 + CRATE.wide } as const;
/** How much of the way of a crate is falling over. */
export const FALLS = 0.3;
/** Seconds for that, and m/s for the rest. */
const TOPPLES = 0.9;
const SHOVES = 0.62;
/** Seconds to undo four knots, to spread a blanket, to pile up seven tins, and to try how one sits. */
export const LONG = { unties: 4, covers: 1.8, props: 5, tries: 9 } as const;
/** When she eats at it. */
const SUPPER = [17.9, 19.2] as const;

/** Where the crates stood, and where the table does afterwards. */
export const spotIn = (world: World): Post => standAt(world.define(PLACES, HOME), SPOT);
export const inCamp = (world: World, at: Point): boolean => far(world.define(PLACES, HOME), at) < CAMP;
const seen = (world: World): boolean => {
  const you = playerAt(world);
  return you !== undefined && far(you, world.define(PLACES, HOME)) < UNSEEN;
};

/**
 * Where one of the two crates is, in the axes of that spot, when it has got so far: 0 where it held up three boards, and 1
 * where it is half of a bench. `turn` is how far it has fallen on its side, 0 to 1, away from the other one.
 */
export interface Lying {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}
export const crateAt = (which: 0 | 1, moved: number): Lying => {
  const s = which === 0 ? -1 : 1;
  const t = clamp01(moved - which);
  const slid = clamp01((t - FALLS) / (1 - FALLS));
  const [from, to] = way(s);
  return { x: lerp(from.x, to.x, slid), z: lerp(from.z, to.z, slid), turn: clamp01(t / FALLS) };
};
/** Where one of them lies when it has fallen over, and where it ends up. */
const way = (s: -1 | 1): readonly [Point, Point] => [
  { x: 0.02 * s, z: s * (0.235 + (CRATE.deep + CRATE.high) / 2) },
  { x: -BENCH.front - CRATE.wide / 2, z: s * (CRATE.high / 2 + 0.01) },
];
/** Behind it, on the way there. */
const behind = (s: -1 | 1): readonly [Point, Point] => {
  const [a, b] = way(s);
  const far_ = far(a, b);
  const [x, z] = [((b.x - a.x) / far_) * 0.68, ((b.z - a.z) / far_) * 0.68];
  return [
    { x: a.x - x, z: a.z - z },
    { x: b.x - x, z: b.z - z },
  ];
};

const now = (world: World, s: TableData, does: Hers): void => {
  s.hers = { does, since: world.time };
};
/** From the axes of that spot into the world. `turn` is a compass turn, 0 the way the crates looked. */
const inSpot = (spot: Post, { x, z }: Point, turn = 0): Post => ({
  ...fromSite(spot, x, z),
  heading: spot.heading + turn,
});
const seat = (spot: Post): Post => inSpot(spot, { x: -BENCH.seat, z: 0 }, Math.PI / 2);

/** It stands in the camp, whole, and hangs from nothing. */
const arrives = (world: World, s: TableData): boolean => {
  const slung = s.load === null ? undefined : world.get(s.load, Slung);
  const body = s.load === null ? undefined : world.get(s.load, Body);
  if (!slung || !body || slung.craft !== null || slung.up || slung.stood < RESTS || broken(slung))
    return false;
  const you = playerAt(world);
  if (you && !you.craft.read.landed && far(you, body.p) < CLEAR) return false;
  return inCamp(world, body.p);
};

/** Everything is where it will be, and nobody has seen how. */
const finishes = (world: World, s: TableData): void => {
  if (s.load !== null) world.despawn(s.load);
  noTable(world);
  spareTop(world);
  const p = findPerson(world, SHE);
  if (p) {
    p.push = false;
    p.rests = null;
  }
  Object.assign(s, { crates: 'bench', moved: 2 });
  put(world, spotIn(world));
  laid(world, s);
};
const laid = (world: World, s: TableData): void => {
  s.owner = 'dagny';
  now(world, s, 'done');
  letGo(world, SHE, BY);
  world.emit('table:laid', { legs: s.leg ? 4 : 3 });
};

/** With both hands, for so many seconds. Says whether she has done it. */
const at = (
  world: World,
  s: TableData,
  p: PersonData,
  to: Post,
  does: 'twist' | 'drape',
  high: number,
  long: number,
): boolean => {
  if (p.works === null && !goes(world, p, to, WALK)) {
    s.hers.since = world.time;
    return false;
  }
  p.works ??= { does, high, until: Infinity };
  if (world.time - s.hers.since < long) return false;
  p.works = null;
  return true;
};

/** One crate after the other: she tips it on its side, and shoves it to where one will sit. */
const shoves = (world: World, s: TableData, p: PersonData, spot: Post): void => {
  const which = Math.floor(s.moved);
  const [from, to] = behind(which === 0 ? -1 : 1);
  const heading = Math.atan2(to.x - from.x, from.z - to.z);
  if (!p.push) {
    if (!goes(world, p, inSpot(spot, from, heading), WALK)) return;
    p.push = true;
    s.hers.since = world.time;
  }
  if (s.moved - which < FALLS) return;
  const end = inSpot(spot, to, heading);
  // Straight ahead, whatever stands there: it goes out of her way.
  if (p.way.length === 0 && far(p, end) > 0.05) {
    p.way = [{ x: end.x, z: end.z }];
    p.pace = SHOVES;
    return;
  }
  if (p.way.length > 0) return;
  p.push = false;
  s.moved = which + 1;
};
/** Every tick: a crate goes as far as she does. */
export const pushes = (world: World): void => {
  const s = world.state(Table);
  if (s.hers.does !== 'shoves' || s.moved >= 2) return;
  const p = findPerson(world, SHE);
  if (!p?.push) return;
  const which = Math.floor(s.moved);
  const toppled = clamp01((world.time - s.hers.since) / TOPPLES) * FALLS;
  const [from, to] = behind(which === 0 ? -1 : 1);
  const own = toSite(spotIn(world), p.x, p.z);
  const slid = clamp01(1 - far(own, to) / far(from, to));
  const t = toppled < FALLS ? toppled : FALLS + (1 - FALLS) * slid;
  s.moved = Math.max(s.moved, which + Math.min(0.999, t));
};

/** Ropes off, boards away, two crates out of the way, and then it rolls to where it will stand from now on. */
export const hers = (world: World): void => {
  const s = world.state(Table);
  const { does } = s.hers;
  if (does === 'done') return;
  if (does === 'waits') {
    if (!arrives(world, s)) return;
    now(world, s, 'unties');
    world.emit('table:given', { legs: s.leg ? 4 : 3 });
    return;
  }
  if (!seen(world)) {
    finishes(world, s);
    return;
  }
  const spot = spotIn(world);
  if (does === 'clears') {
    spareTop(world);
    if (s.crates === 'laid' && topOff(world)) s.crates = 'bare';
    if (topAway(world) && engage(world, SHE, BY)) now(world, s, 'shoves');
    return;
  }
  const p = engage(world, SHE, BY);
  if (!p) return;
  switch (does) {
    case 'unties': {
      const body = s.load === null ? undefined : world.get(s.load, Body);
      if (!body || s.load === null) {
        now(world, s, 'clears');
        return;
      }
      const { x, z } = body.p;
      const heading = Math.atan2(x - p.x, p.z - z);
      if (!at(world, s, p, { ...fromSite({ x, z, heading }, 0, 0.97), heading }, 'twist', 0.75, LONG.unties))
        return;
      const turn = quatToHeading(body.q);
      world.despawn(s.load);
      s.load = null;
      put(world, { x, z, heading: turn });
      // The boards on her crates are somebody else's errand, and she is that too.
      letGo(world, SHE, BY);
      now(world, s, 'clears');
      return;
    }
    case 'shoves':
      if (s.moved < 2) shoves(world, s, p, spot);
      else now(world, s, 'covers');
      return;
    case 'covers':
      if (!at(world, s, p, inSpot(spot, { x: -0.42, z: 0 }, -Math.PI / 2), 'drape', 0.45, LONG.covers))
        return;
      s.crates = 'bench';
      now(world, s, 'brings');
      return;
    case 'brings':
      // She lets it down on the side that is not her bench.
      if (brings(world, s, p, { ...spot, heading: spot.heading + Math.PI }))
        now(world, s, s.leg ? 'tries' : 'props');
      return;
    case 'props': {
      const corner = fromSite(s.stood!, FOOT, FOOT);
      const heading = Math.atan2(s.stood!.x - corner.x, corner.z - s.stood!.z);
      if (
        at(world, s, p, { ...fromSite({ ...corner, heading }, 0, 0.62), heading }, 'drape', 0.3, LONG.props)
      )
        now(world, s, 'tries');
      return;
    }
    case 'tries':
      if (p.rests !== 'sits' && !goes(world, p, seat(spot), WALK)) {
        s.hers.since = world.time;
        return;
      }
      p.rests = 'sits';
      if (world.time - s.hers.since > LONG.tries) laid(world, s);
  }
};

/** Her supper, at a table with two sides to it. */
export const supper = (world: World): (Post & { readonly stays: true }) | undefined => {
  const s = world.state(Table);
  const h = hourOf(world);
  return s.hers.does === 'done' && h >= SUPPER[0] && h < SUPPER[1]
    ? { ...seat(spotIn(world)), stays: true }
    : undefined;
};
/** She sits down when she gets there, and gets up when there is anything else. */
export const eats = (world: World): void => {
  const p = findPerson(world, SHE);
  if (!p || p.busy === BY) return;
  const to = supper(world);
  const there = to !== undefined && p.busy === null && !p.aboard && p.way.length === 0 && far(p, to) < 0.15;
  if (there) {
    p.rests = 'sits';
    p.works ??= { does: 'sup', high: 1.15, until: Infinity };
  } else if (p.rests === 'sits') {
    p.rests = null;
    if (p.works?.does === 'sup') p.works = null;
  }
};
/** What her crates are at this moment. The boards are off them as soon as she has those in her arms. */
export const cratesOf = (world: World): Crates => {
  const { crates } = world.state(Table);
  return crates === 'laid' && topOff(world) ? 'bare' : crates;
};
/** How many tins there are under that corner of it: she puts one on the other, and seven is what it takes. */
export const TINS = 7;
export const tinsUnder = (
  { leg, hers: { does, since } }: Pick<TableData, 'leg' | 'hers'>,
  time: number,
): number => {
  if (leg) return 0;
  if (does === 'props') return Math.min(TINS, Math.floor(((time - since) / LONG.props) * (TINS + 0.6)));
  return does === 'tries' || does === 'done' ? TINS : 0;
};
