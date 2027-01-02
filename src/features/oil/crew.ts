import type { World } from '#kernel/index.ts';
import {
  goTo,
  halt,
  homeOf,
  HURRY,
  letGo,
  ROLLS,
  WALK,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { DRUMS, Oil, type Does, type Hand } from './api.ts';
import { netOf, type Net } from './net.ts';
import { BY, hired, lay, REACH } from './roll.ts';
import { CLOTH, inOrder, outward, squareAt, wayFor } from './town.ts';
import { far, headingOn, off, spotOn, toward } from './way.ts';

/** Who comes for it, and whose tablecloth that is. */
export const CREW = ['oleg', 'yara'] as const;
export const HERS = 'hedda';
/** Nobody goes near it under a helicopter: metres from there along the ground, and above it. */
const CLEAR = { away: 22, over: 40 } as const;
/** Seconds to untie the net, and to gather it up. */
const UNTIES = 2.8;
const GATHERS = 2.8;
/** The next one is tipped over once the last has rolled so far, metres. */
const LEAVES = 1.9;
/** Metres from the middle of the net to where they wait for their turn, and how far apart they stand. */
const WAITS = { off: 1.55, apart: 1.1 } as const;
/** After so many seconds at the same thing something is in their way, and it gets done all the same. */
const LATE = 75;
/** With a net in their arms they do not hurry. */
const CARRIES = WALK * 0.9;

const windy = (world: World, { body: { p } }: Net): boolean => {
  const you = playerAt(world);
  if (!you || you.craft.read.landed || you.craft.wrecked) return false;
  return far(you, p) < CLEAR.away && you.y - p.y < CLEAR.over;
};

/** The net is down among the houses. So many of its drums have something in them, and the last ones in the row have not. */
export const unload = (world: World, n: Net, drums: number): void => {
  const s = world.state(Oil);
  const [who] = CREW;
  const p = hired(world, who);
  const order = p ? inOrder(n, outward(world, p, n)) : Array.from({ length: DRUMS }, (_, i) => i);
  s.unload = { open: false, left: order.slice(0, drums), empty: order.slice(drums) };
  s.crew = {};
};

/** Where somebody stands until it is their turn: behind the net, seen from the rack. */
const waitsAt = (world: World, p: PersonData, n: Net): Point & { heading: number } => {
  const heading = outward(world, p, n);
  const side = p.who === CREW[0] ? -0.5 : 0.5;
  return { ...off(n.body.p, heading, -WAITS.off, side * WAITS.apart), heading };
};

/** They have begun with the next thing. */
const next = (world: World, me: Hand, does: Does, drum: number | null = me.drum): void => {
  Object.assign(me, { does, drum, since: world.time });
};
/** Down with both hands to something that lies on the ground, for so many seconds. True once they have it. */
const picks = (world: World, me: Hand, p: PersonData, heading: number, seconds: number): boolean => {
  if (!p.works) {
    halt(p, heading);
    me.since = world.time;
    p.works = { does: 'lift', high: 0.3, until: Infinity };
  }
  if (world.time - me.since < seconds) return false;
  p.works = null;
  return true;
};
/** Home with what they have in their arms. */
const stows = (world: World, p: PersonData): void => {
  const home = homeOf(world, p, 'bed');
  if (home && !goTo(world, p, home, CARRIES)) return;
  p.holds = null;
  leave(world, p.who);
};

const step = (world: World, me: Hand, p: PersonData): void => {
  const s = world.state(Oil);
  const n = netOf(world);
  const u = s.unload!;
  const now = (does: Does, drum?: number | null): void => {
    next(world, me, does, drum);
  };
  const ago = world.time - me.since;
  const others = (...does: readonly Does[]): boolean =>
    Object.values(s.crew).some((h) => h !== me && does.includes(h.does));
  const r = s.rolls.find((q) => q.drum === me.drum);
  const size = p.size ?? 1;

  switch (me.does) {
    case 'comes':
      if (!n || windy(world, n)) {
        halt(p, n ? toward(p, n.body.p) : null);
        me.since = world.time;
      } else if (goTo(world, p, waitsAt(world, p, n), HURRY * 0.8))
        now(u.open || others('unties') ? 'waits' : 'unties');
      return;
    case 'unties': {
      if (!n) return;
      const at = waitsAt(world, p, n);
      const near = { ...off(n.body.p, at.heading, -0.95), heading: at.heading };
      if (!p.works) {
        if (!goTo(world, p, near)) return;
        me.since = world.time;
        p.works = { does: 'lift', high: 0.98, until: Infinity };
      }
      if (ago < UNTIES || p.works.until !== Infinity) return;
      p.works = null;
      u.open = true;
      world.emit('oil:open', { who: p.who });
      now('waits');
      return;
    }
    case 'waits': {
      const [drum] = u.left;
      if (!n || (u.open && drum === undefined && (u.empty.length > 0 || others('gathers', 'stows')))) {
        leave(world, p.who);
        return;
      }
      if (!goTo(world, p, waitsAt(world, p, n), HURRY * 0.8) || !u.open) return;
      if (drum === undefined) {
        // Not while somebody still stands on it.
        if (!others('goes', 'tips', 'rounds')) now('gathers');
        return;
      }
      if (s.rolls.some((q) => !q.free && q.at < LEAVES)) return;
      u.left = u.left.slice(1);
      s.rolls.push({ drum, ...wayFor(world, p, n, drum), lies: 0, at: 0, pace: 0, free: false });
      now('goes', drum);
      return;
    }
    case 'goes': {
      if (!r) return;
      const heading = headingOn(r.way, 0);
      if (goTo(world, p, { ...off(r.stood, heading, -REACH * size), heading })) now('tips');
      return;
    }
    case 'tips':
      if (r && r.lies < 1) return;
      p.works = null;
      now('rounds');
      return;
    case 'rounds': {
      if (!r) return;
      const heading = headingOn(r.way, 0);
      if (goTo(world, p, { ...spotOn(r.way, -ROLLS * size), heading })) now('rolls');
      return;
    }
    case 'rolls':
      if (r && !r.free) return;
      p.works = null;
      now('waits', null);
      return;
    case 'gathers': {
      if (!n) {
        leave(world, p.who);
        return;
      }
      const heading = toward(p, n.body.p);
      if (!p.works && !goTo(world, p, off(n.body.p, heading, -0.9))) return;
      if (!picks(world, me, p, heading, GATHERS)) return;
      p.holds = { kind: 'netting', mass: 18, fragile: 0, condition: 1 };
      world.despawn(n.entity);
      s.net = null;
      now('stows');
      return;
    }
    case 'stows':
      stows(world, p);
  }
};
/** Hedda wants her tablecloth back. */
const cloth = (world: World): void => {
  const s = world.state(Oil);
  if (!s.cloth && !s.crew[HERS]) return;
  // Something is going to come down on it, or has.
  if (s.net !== null) return;
  const p = hired(world, HERS);
  if (!p || p.aboard) return;
  const me = (s.crew[HERS] ??= { does: 'comes', since: world.time, drum: null });
  const at = squareAt(world);
  switch (me.does) {
    case 'comes': {
      const heading = toward(p, at);
      if (!p.works && !goTo(world, p, off(at, heading, -(CLOTH.wide / 2 + 0.15)))) return;
      if (!picks(world, me, p, heading, GATHERS)) return;
      s.cloth = false;
      p.holds = { kind: 'tablecloth', mass: 1, fragile: 0, condition: 1 };
      next(world, me, 'stows');
      return;
    }
    default:
      stows(world, p);
  }
};
const leave = (world: World, who: string): void => {
  letGo(world, who, BY);
  Reflect.deleteProperty(world.state(Oil).crew, who);
};

const over = (world: World): void => {
  const s = world.state(Oil);
  // What has run out stays where it is, and the net under it, until nobody looks.
  if (s.unload && netOf(world)) s.unload.over = true;
  else s.unload = null;
  world.emit('oil:done', { drums: s.rack.length });
};

/** Ten times a second. */
export const work = (world: World): void => {
  const s = world.state(Oil);
  const u = s.unload;
  if (u && !u.over) {
    for (const who of CREW) {
      if (!s.crew[who] && u.open && u.left.length === 0) continue;
      const p = hired(world, who);
      if (p && !p.aboard) step(world, (s.crew[who] ??= { does: 'comes', since: world.time, drum: null }), p);
    }
    if (Object.values(s.crew).some((h) => world.time - h.since > LATE)) finish(world);
    else if (u.open && u.left.length + s.rolls.length + Object.keys(s.crew).length === 0) over(world);
  }
  cloth(world);
};

/** Hours have gone by, or something is in their way: all of it is where it belongs. */
export const finish = (world: World): void => {
  const s = world.state(Oil);
  const u = s.unload;
  if (u && !u.over) {
    for (const r of s.rolls) lay(world, r.drum, r.turned);
    for (const drum of u.left) lay(world, drum, 0);
    s.rolls = [];
    u.left = [];
    const n = netOf(world);
    if (n && u.empty.length === 0) {
      world.despawn(n.entity);
      s.net = null;
    }
    over(world);
  }
  if (s.net === null && !s.unload) s.cloth = false;
  for (const who of Object.keys(s.crew)) {
    const p = hired(world, who);
    if (p?.holds?.kind === 'netting' || p?.holds?.kind === 'tablecloth') p.holds = null;
    leave(world, who);
  }
};
