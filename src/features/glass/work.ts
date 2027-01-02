import { lerp, smoothstep, type World } from '#kernel/index.ts';
import { leftIn, takeOne } from '#features/cargo/api.ts';
import { between, hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import {
  CAREFUL,
  findPerson,
  isAt,
  livesAt,
  type Errand,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import {
  CARRIER,
  CRATES,
  Glass,
  HELPER,
  HOLDS,
  LOADS,
  TOWN,
  type Does,
  type GlassData,
  type Task,
} from './api.ts';
import { calledIn } from './desk.ts';
import { aside, before, besideCrate, crates, far, nextCrate, panes, WINDOWS } from './windows.ts';

/**
 * How the glass gets into the windows. He fetches one pane after the other, and nobody may talk to him while he does. She
 * goes before him with pliers and behind him with putty. When somebody needs her elsewhere, he does all of it himself.
 */

/** What he has in his arms, by its name in assets/places/freight.py, and how far apart his hands are then, metres. */
export const PANE = 'pane';
const WIDE = 0.43;
/** They stop early enough for him to light the lamps. */
export const DAY = [7.4, 15.4] as const;
/** Seconds: until he has hold of a pane, until it is out of the straw, to lift it into its frame, and to hold it there. */
const GRIPS = 1;
const DRAWS = 1.9;
const SETS = 1.9;
const PRESSES = 2.4;
/** And hers: with the putty all the way round, and with the pliers at four nails. */
const SEALS = 8;
export const PULLS = 11;
/** Faster than this they only go with a pane in their arms if they run from a rotor, m/s. */
const RUNS = 3;
/** How many windows may stand open before him. */
const AHEAD = 2;
/** When she is nearer than this to where she is needed, he leaves it to her. */
const AT_HAND = 15;
/** He stops and shields it while a helicopter is in the air so close and so low over him, metres. */
const BLOWN = { away: 42, high: 30 } as const;
/** How high his hands are when he takes hold of a pane, when it is out, and when it stands on the sill. And how far ahead. */
const HANDS = { down: 0.82, out: 1.25, sill: 1.68, near: 0.34, frame: 0.47 } as const;
const NAILS = [1.2, 1.95] as const;
/** Where the putty goes, in her own axes. */
const FRAME = { half: 0.37, low: 1.02, high: 2.12, ahead: -0.44 } as const;

const works = between(...DAY);
const other = (who: string): string => (who === CARRIER ? HELPER : CARRIER);
const carries = (p: PersonData | undefined): boolean => p?.holds?.kind === PANE;

/** All that is still to be put in, and finds a window. */
export const left = (world: World): number =>
  Math.min(WINDOWS - world.state(Glass).glass, panes(world) + (carries(findPerson(world, CARRIER)) ? 1 : 0));
/** That, and what is on its way: they begin with the boards as soon as somebody has said yes. */
const coming = (world: World): number =>
  LOADS.includes(world.state(Jobs).active?.about ?? '')
    ? Math.min(WINDOWS - world.state(Glass).glass, CRATES * HOLDS)
    : left(world);

/** She is about, and nobody else has asked for her. */
const helped = (world: World, s: GlassData): boolean => {
  const she = findPerson(world, HELPER);
  return she?.busy === null && far(she, before(world, s.glass)) < AT_HAND;
};
/** The other one is at that already. */
const claimed = (s: GlassData, p: PersonData, does: Does, window: number): boolean => {
  const t = s.hands[other(p.who)];
  return t?.does === does && t.window === window;
};

/** What somebody does next, or nothing when there is nothing left to do today. */
const choose = (world: World, s: GlassData, p: PersonData): Task | undefined => {
  const task = (does: Does, window: number): Task => ({ does, window, since: null });
  const day = works(world);
  // Nobody stands before the first one until Tilda has looked out of it.
  const putty = s.sealed < s.glass && s.look === null && !claimed(s, p, 'seals', s.sealed);
  const open = s.glass + Math.min(AHEAD, coming(world));
  if (p.who === HELPER) {
    if (putty) return task('seals', s.sealed);
    // One window after the other: boards are only counted.
    if (day && s.off < open && !claimed(s, p, 'pulls', s.off)) return task('pulls', s.off);
    return day && left(world) > 0 ? task('waits', s.glass) : undefined;
  }
  if (carries(p)) return task('brings', s.glass);
  const alone = !helped(world, s);
  if (alone && putty) return task('seals', s.sealed);
  if (!day || left(world) === 0) return undefined;
  // He takes none out before there is a window for it.
  if (s.off > s.glass) return task('takes', s.glass);
  return alone ? task('pulls', s.off) : task('waits', s.glass);
};

/** A rotor is so close over them that it would take it out of their hands. */
const blown = (world: World, p: Point): boolean => {
  const you = playerCraft(world);
  if (!you || you.craft.read.landed || you.craft.read.height > BLOWN.high) return false;
  return far(world.need(you.entity, Body).p, p) < BLOWN.away;
};

/** Where somebody has to be for it. */
const spotFor = (world: World, p: PersonData, { does, window }: Task): Errand | undefined => {
  if (does === 'lifts') return p;
  if (does === 'waits') return aside(world, window);
  if (does !== 'takes') return before(world, window);
  const crate = nextCrate(world);
  return crate && besideCrate(world, crate);
};
/** Where those two would be, if nobody asks them for anything. */
export const sentTo = (world: World, p: PersonData): Errand | undefined => {
  const t = world.state(Glass).hands[p.who];
  if (!t) return undefined;
  const { x, z, heading } = p;
  if (carries(p) && blown(world, p)) return { x, z, heading, stays: true, shields: true };
  const at = spotFor(world, p, t);
  if (!at) return undefined;
  // Two do not fit before one window. Whoever comes second waits beside it.
  const they = findPerson(world, other(p.who));
  const taken = they?.aboard === null && far(they, at) < 0.7 && far(p, at) > 0.4;
  const to = taken && t.does !== 'takes' && t.does !== 'waits' ? aside(world, t.window) : at;
  return { x: to.x, z: to.z, heading: to.heading, stays: true };
};

const rest = (p: PersonData): void => {
  p.works = p.hand = null;
};

/** With a thumb full of putty round the frame: up one side, across, and down the other. */
const round = (u: number): { x: number; y: number; z: number } => {
  const { half, low, high, ahead: z } = FRAME;
  const [tall, wide] = [high - low, 2 * half];
  const at = u * 2 * (tall + wide);
  if (at < tall) return { x: half, y: low + at, z };
  if (at < tall + wide) return { x: half - (at - tall), y: high, z };
  if (at < 2 * tall + wide) return { x: -half, y: high - (at - tall - wide), z };
  return { x: -half + (at - 2 * tall - wide), y: low, z };
};

/** They stand where they should, and have done for so many seconds. */
const at = (world: World, s: GlassData, p: PersonData, t: Task, ago: number): void => {
  const { window } = t;
  const { who } = p;
  const until = Infinity;
  const next = (then = choose(world, s, p)): void => {
    rest(p);
    if (then) s.hands[who] = then;
    else Reflect.deleteProperty(s.hands, who);
  };
  switch (t.does) {
    case 'takes': {
      p.works = { does: 'lift', high: HANDS.down, wide: WIDE, until };
      const crate = nextCrate(world);
      if (ago < GRIPS || !crate) return;
      takeOne(world, crate);
      p.holds = { kind: PANE, mass: 10, fragile: 0, condition: 1, wide: WIDE, own: true };
      s.hands[who] = { does: 'lifts', window, since: world.time };
      return;
    }
    case 'lifts': {
      const high = lerp(HANDS.down, HANDS.out, smoothstep(0, DRAWS, ago));
      p.works = { does: 'lift', high, wide: WIDE, until };
      if (ago >= DRAWS) next();
      return;
    }
    case 'brings':
      next({ does: 'sets', window, since: world.time });
      return;
    case 'sets': {
      const u = smoothstep(0, SETS, ago);
      const high = lerp(HANDS.out, HANDS.sill, Math.min(1, u * 1.5));
      p.works = { does: 'lift', high, wide: WIDE, ahead: lerp(HANDS.near, HANDS.frame, u), until };
      if (ago >= SETS && carries(p)) {
        p.holds = null;
        s.glass = window + 1;
        s.last = hoursAt(world);
        world.emit('glass:in', { window, who, count: s.glass });
        if (window === 0) calledIn(world);
        if (left(world) === 0) world.emit('glass:all', { count: s.glass, came: s.came });
      }
      if (ago >= SETS + PRESSES) next();
      return;
    }
    case 'seals':
      p.hand = round(Math.min(1, ago / SEALS));
      if (ago < SEALS) return;
      s.sealed = Math.max(s.sealed, window + 1);
      world.emit('glass:sealed', { window, who });
      next();
      return;
    case 'pulls': {
      // From the top down, and each nail takes its time.
      const nail = Math.min(3, Math.floor((ago / PULLS) * 4));
      p.works = { does: 'twist', high: lerp(NAILS[1], NAILS[0], nail / 3), until };
      if (ago < PULLS) return;
      s.off = window + 1;
      world.emit('glass:bare', { window, who });
      next();
      return;
    }
    case 'waits':
      next();
  }
};

const step = (world: World, s: GlassData, p: PersonData, t: Task): void => {
  const has = carries(p);
  const gone =
    // Somebody has taken it out of his hands, or there is nothing left in the crates.
    ((t.does === 'brings' || t.does === 'lifts') && !has) ||
    (t.does === 'takes' && !nextCrate(world)) ||
    // It is in, and then something took him away from it.
    (t.does === 'sets' && t.since === null && s.glass > t.window) ||
    // He was going to do her work, and there she is.
    ((t.does === 'pulls' || t.does === 'seals') &&
      t.since === null &&
      p.who === CARRIER &&
      helped(world, s)) ||
    // Whoever waits looks about for something to do all the time.
    t.does === 'waits';
  if (gone) {
    const then = choose(world, s, p);
    if (then?.does !== t.does || then.window !== t.window) {
      rest(p);
      if (then) s.hands[p.who] = then;
      else Reflect.deleteProperty(s.hands, p.who);
    }
    return;
  }
  if (has && p.pace < RUNS) p.pace = CAREFUL;
  const spot = spotFor(world, p, t);
  if (!spot || !isAt(p, spot)) {
    // On their way, or they look up at a helicopter that comes.
    if (t.since !== null) rest(p);
    t.since = null;
    return;
  }
  t.since ??= world.time;
  at(world, s, p, t, world.time - t.since);
};

/** Ten times a second: those two get on with it. */
export const goOn = (world: World): void => {
  const s = world.state(Glass);
  if (Object.keys(s.hands).length === 0 && coming(world) === 0 && s.sealed === s.glass) return;
  for (const who of [CARRIER, HELPER]) {
    const p = findPerson(world, who);
    if (!p || !livesAt(who, TOWN)(world)) continue;
    const t = s.hands[who];
    if (t && p.busy === null) step(world, s, p, t);
    else if (t) t.since = null;
    else {
      const then = choose(world, s, p);
      if (then) s.hands[who] = then;
    }
  }
};

/** Hours for a window, all in all: there and back with each pane, and what else there is to do. */
const ROUND = { way: 2.4, pace: 1.2, rest: 16, hour: 180 } as const;
const lasts = (world: World, window: number): number => {
  const from = crates(world)[0]?.at;
  const metres = from && 'x' in from ? far(from, before(world, window)) : 0;
  return ((metres * ROUND.way) / ROUND.pace + ROUND.rest) / ROUND.hour;
};

/** So many hours have gone by at once, and they have gone on with it for as long as it was day. */
export const catchUp = (world: World, hours: number): void => {
  const s = world.state(Glass);
  for (const who of Object.keys(s.hands)) {
    const p = findPerson(world, who);
    if (p?.busy === null) rest(p);
  }
  s.hands = {};
  const now = hoursAt(world);
  let time = 0;
  for (let day = Math.floor((now - hours) / 24); day * 24 < now; day++)
    time += Math.max(0, Math.min(now, day * 24 + DAY[1]) - Math.max(now - hours, day * 24 + DAY[0]));
  if (time === 0) return;
  const before = s.glass;
  const he = findPerson(world, CARRIER);
  while (left(world) > 0) {
    time -= lasts(world, s.glass);
    if (time < 0) break;
    const crate = nextCrate(world);
    if (he && carries(he)) he.holds = null;
    else if (crate) takeOne(world, crate);
    s.glass++;
  }
  if (s.glass === before) return;
  s.sealed = s.glass;
  s.off = Math.max(s.off, s.glass + Math.min(AHEAD, left(world)));
  s.last = now;
  if (left(world) === 0) world.emit('glass:all', { count: s.glass, came: s.came });
};

/** Crates with nothing in them any more, and what is left over when there is no window for it. */
export const empties = (world: World): number[] =>
  crates(world).flatMap((c) => (leftIn(world, c) === 0 || world.state(Glass).glass >= WINDOWS ? [c.id] : []));
