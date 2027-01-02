import { wrapAngle, type World } from '#kernel/index.ts';
import { between, dayOf, hourOf } from '#features/clock/api.ts';
import {
  climbOff,
  climbOn,
  engage,
  findPerson,
  paceTo,
  sendHome,
  standsOn,
  wave,
  type DeckSpot,
  type PersonData,
} from '#features/people/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { Ferry, type FerryData, type Step, type Visit } from './api.ts';
import { boatOf, isThere, put, type Boat } from './boat.ts';
import { BY, comeDown, goBack, LUKA, OLEG, send, toward } from './crew.ts';
import { HULL } from './hull.ts';
import { haulsAt, LINE_HIGH } from './rope.ts';
import { ACROSS, catcher, END, other, shore, side, STEP, waiter, type Bank } from './water.ts';
import site from './site.json' with { type: 'json' };

/** A ferry is there so that one can go over and come back. In the evening one of two brothers does. */

/** When they go: after the bread and after the vats, and early enough to be home again by lamplight. */
const LEAVES = between(16.4, 17.5);
const LATE = 18.5;
/** It can wait for a dry evening. */
const WET = 0.25;

/** Seconds they look at each other first, after four years, and how long they hold on to each other, and talk. */
const MEETS = {
  first: { stares: 3.4, holds: 7, talks: 44 },
  again: { stares: 0.4, holds: 2.4, talks: 34 },
} as const;
const CLOSE = 0.42;
const APART = 1.05;

const endAt = (at: Bank, to: Bank): DeckSpot => ({
  x: 0,
  z: side(at) * END,
  turn: to === 'teasel' ? 0 : Math.PI,
});

/** Whoever crosses pulls, hand over hand, at a rope that comes from where he wants to be. */
const pull = (p: PersonData, to: Bank): void => {
  if (p.works?.does === 'haul') return;
  p.works = { does: 'haul', high: LINE_HIGH, until: 0, ...(to === 'sorrel' && { right: true }) };
};
const setOut = (world: World, s: FerryData, v: Visit, from: Bank): void => {
  s.at = 'river';
  s.pulled = { to: other(from), how: 'moored' };
  world.emit('ferry:leaves', { from, who: v.who });
};

/** You have let go of her, and the rope is fast on both sides. Nobody has to ask Oleg where he is going. */
export const launch = (world: World): void => {
  const s = world.state(Ferry);
  const since = world.time;
  s.up = since;
  s.visit = {
    ...{ who: OLEG, host: LUKA, from: 'sorrel', back: false, does: 'crosses', since },
    first: true,
  };
  s.last = { day: dayOf(world), who: OLEG };
  world.emit('ferry:up', { hull: s.hull! });
  setOut(world, s, s.visit, 'sorrel');
};

const free = (world: World, who: string): boolean => {
  const p = findPerson(world, who);
  return p?.busy === null && p.aboard === null;
};
/** Whether it is time for the one who was visited last to go over. */
const due = (world: World, s: FerryData): boolean =>
  s.up !== null &&
  s.torn === null &&
  s.visit === null &&
  LEAVES(world) &&
  (s.last?.day ?? 0) < dayOf(world) &&
  rainAt(world, site.x, site.z) < WET &&
  free(world, OLEG) &&
  free(world, LUKA);

/** Ten times a second, once she goes over. */
export const visiting = (world: World): void => {
  const s = world.state(Ferry);
  const b = boatOf(world);
  if (!b || s.up === null) return;
  if (due(world, s)) {
    const who = s.last?.who === OLEG ? LUKA : OLEG;
    const [from, host]: [Bank, string] = who === OLEG ? ['sorrel', LUKA] : ['teasel', OLEG];
    s.visit = { who, host, from, back: false, does: 'comes', since: world.time };
    s.last = { day: dayOf(world), who };
  }
  const v = s.visit;
  if (!v) return;
  if (v.does === 'parts') {
    const gone = [v.who, v.host].map((who) => goBack(world, who));
    if (!gone.every(Boolean)) return;
    s.visit = null;
    s.crossings++;
    world.emit('ferry:parts', { who: v.who });
    return;
  }
  const p = engage(world, v.who, BY);
  const h = engage(world, v.host, BY);
  if (p && h) visit(world, s, v, b, p, h);
};

const visit = (world: World, s: FerryData, v: Visit, b: Boat, p: PersonData, h: PersonData): void => {
  const now = (does: Step): void => {
    v.does = does;
    v.since = world.time;
  };
  const from = v.back ? other(v.from) : v.from;
  const to = other(from);
  if (v.does !== 'meets' && comeDown(world, h, waiter(other(v.from)))) {
    h.face = toward(h, v.does === 'comes' ? shore(v.from) : b.body.p);
    h.chats = 0;
  }
  switch (v.does) {
    case 'comes':
      if (s.at === from) {
        if (comeDown(world, p, shore(from))) {
          now('boards');
          return;
        }
      } else if (comeDown(world, p, catcher(from))) {
        pull(p, to);
        s.pulled = { to: from, how: 'moored' };
        now('fetches');
        return;
      }
      // Somebody has kept him, and it gets dark.
      if (hourOf(world) > LATE) now('parts');
      return;
    case 'fetches':
      if (!isThere(world, b)) return;
      p.works = null;
      s.at = from;
      now('comes');
      return;
    case 'boards':
      if (!p.deck) climbOn(world, p, b.entity, endAt(from, to), HULL.deck, STEP);
      if (!standsOn(p, b.entity) || !paceTo(p, haulsAt(b.body))) return;
      setOut(world, s, v, from);
      if (v.back) wave(world, v.host, 6);
      now('crosses');
      return;
    case 'crosses':
      if (paceTo(p, haulsAt(b.body))) pull(p, to);
      if (!isThere(world, b)) return;
      p.works = null;
      s.at = to;
      world.emit('ferry:lands', { at: to, who: v.who });
      now('lands');
      return;
    case 'lands': {
      if (p.deck) {
        const on = { ...shore(to), heading: to === 'teasel' ? ACROSS : wrapAngle(ACROSS + Math.PI) };
        if (paceTo(p, endAt(to, to))) climbOff(world, p, on, STEP);
        return;
      }
      if (v.back) {
        now('parts');
        return;
      }
      p.hugs = h.hugs = 0;
      world.emit('ferry:meets', { who: v.who, first: v.first === true });
      now('meets');
      return;
    }
    case 'meets':
      meet(world, v, p, h, now);
  }
};

/** Two brothers on one bank. */
const meet = (world: World, v: Visit, p: PersonData, h: PersonData, now: (does: Step) => void): void => {
  const { stares, holds, talks } = MEETS[v.first ? 'first' : 'again'];
  const to = other(v.from);
  p.face = toward(p, h);
  /** He comes so close, from where he has waited. */
  const comes = (metres: number): boolean => {
    const at = shore(to);
    const way = toward(at, waiter(to));
    const beside = { x: at.x + Math.sin(way) * metres, z: at.z - Math.cos(way) * metres };
    send(world, h, { ...beside, heading: wrapAngle(way + Math.PI) }, metres < APART ? 1.1 : 0.7);
    return h.way.length === 0;
  };
  if (p.hugs === 0) {
    h.face = toward(h, p);
    if (world.time - v.since < stares || !comes(CLOSE)) return;
    p.hugs = h.hugs = world.time + holds;
  } else if (world.time > p.hugs) {
    comes(APART);
    // First the one, then the other, and never for long.
    const k = Math.floor((world.time - p.hugs) / 4.5) % 2;
    const talking = k === 0 ? h : p;
    if ((talking.chats ?? 0) < world.time) talking.chats = world.time + 3.9;
    if (world.time < p.hugs + talks) return;
    p.hugs = h.hugs = 0;
    p.chats = h.chats = 0;
    v.back = true;
    now('boards');
  }
};

/** Time has passed, and they have been over and back. */
export const over = (world: World): void => {
  const s = world.state(Ferry);
  const v = s.visit;
  if (!v) return;
  put(world, v.does === 'comes' ? (s.at === 'river' ? other(v.from) : s.at) : v.from);
  for (const who of [v.who, v.host]) {
    const p = findPerson(world, who);
    if (p?.busy !== BY) continue;
    p.holds = null;
    p.chats = 0;
    sendHome(world, p);
  }
  s.visit = null;
  s.crossings++;
  world.emit('ferry:parts', { who: v.who });
};
