import type { World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { Oil, OIL, TOWN } from '#features/oil/api.ts';
import { findPerson, type Errand, type PersonData } from '#features/people/api.ts';
import { inStock } from '#features/stock/api.ts';
import {
  burning,
  eveningOf,
  FIELD,
  HELPER,
  Lamps,
  lighted,
  LIGHTER,
  lighter,
  MOTHER,
  outWithPole,
  STREET,
  type LampsData,
  type Round,
} from './api.ts';
import { fill, light } from './hours.ts';
import { before, FLAME, isAt, onStreet, poleAt, tapAt, watchAt } from './posts.ts';

/** What he lights them with, by its name in assets/places/freight.py. */
export const POLE = 'lighter';
/**
 * Hours from noon until he sets out. On the first evening nobody can make him wait for the dark. And so late that he leaves
 * it for that day, and how long it takes to light all of them.
 */
const DUSK = 5.35;
const EAGER = 3.5;
const LATE = 9.6;
const ALL = 0.9;
/** Seconds: for the can, for taking the pole or leaning it back, until a wick has caught, and how long they look at that. */
const FILLS = 3.2;
const TAKES = 0.7;
const KINDLES = { post: 2.1, stake: 1.5 } as const;
const LOOKS = { post: 1.2, stake: 0.7 } as const;
/**
 * The very first is lit before the eyes of his mother. He stands there with his pole until she has put her tablecloth away
 * and has come out again, but not for longer than so many seconds. Then they look at each other, and afterwards she stays.
 */
const WAITS = 50;
const GREETS = 1.4;
const SMILES = 4.5;
const LINGERS = 9;
/** How high the tap is, and how far below a flame the tip of the pole, metres. */
const TAP = 0.34;
const BELOW = 0.07;
/** She begins when so many burn in the street. */
const BEGINS = 5;

/** Hours since noon, for as long as it is one evening. */
const late = (world: World): number => {
  const now = hoursAt(world);
  return now - 12 - 24 * eveningOf(now);
};
/** No drum is on its way through the square. */
const quiet = (world: World): boolean => {
  const { rolls, unload } = world.state(Oil);
  return rolls.length === 0 && (unload === null || unload.left.length === 0);
};

const begin = (world: World, s: LampsData): void => {
  const now = late(world);
  if (now > LATE) return;
  const who = lighter(world);
  if (
    who &&
    !outWithPole(world) &&
    !lighted(world) &&
    now > (s.evenings === 0 && who === LIGHTER ? EAGER : DUSK) &&
    findPerson(world, who)?.busy === null &&
    inStock(world, TOWN, OIL) > 0 &&
    quiet(world)
  )
    s.rounds[who] = { does: 'fills', lamp: null, since: null, count: 0 };
  if (
    !s.rounds[HELPER] &&
    lighted(world) &&
    burning(world) >= BEGINS &&
    s.lit.slice(STREET).every((f) => f === null)
  )
    s.rounds[HELPER] = { does: 'lights', lamp: STREET, since: null, count: 0 };
};

/** The next one that is still dark, for somebody. */
const next = (s: LampsData, who: string): number | null => {
  const from = who === HELPER ? STREET : 0;
  const to = who === HELPER ? STREET + FIELD : STREET;
  for (let lamp = from; lamp < to; lamp++) if (s.lit[lamp] === null) return lamp;
  return null;
};

/** Where somebody has to be for what comes next. */
const spotFor = (world: World, r: Round): Errand | undefined => {
  if (r.does === 'fills') return tapAt(world);
  if (r.does !== 'lights') return poleAt(world).by;
  return r.lamp === null ? undefined : before(world, r.lamp);
};
/** His mother wants to see the first one burn. */
const comes = (world: World, s: LampsData): boolean => {
  const first = s.lit[0];
  return (
    s.evenings === 1 && s.rounds[LIGHTER] !== undefined && !(first && world.time - first.since > LINGERS)
  );
};
/** Where those would be, if nobody asks them for anything. Neither sleep nor rain keeps them from it. */
export const sentTo = (world: World, p: PersonData): Errand | undefined => {
  const s = world.state(Lamps);
  const r = s.rounds[p.who];
  const at = r ? spotFor(world, r) : p.who === MOTHER && comes(world, s) ? watchAt(world) : undefined;
  return at && { ...at, stays: true, wakes: true, soaks: true };
};

/** He stands at the first one, and she is not there yet. */
const waits = (world: World, s: LampsData, he: PersonData, r: Round): boolean => {
  if (s.evenings !== 1 || he.who !== LIGHTER || r.lamp !== 0 || s.lit[0] !== null) return false;
  r.waits ??= world.time;
  const she = findPerson(world, MOTHER);
  const here = she?.busy === null && isAt(she, watchAt(world)) && !world.state(Oil).cloth;
  if (here) r.waits = Math.min(r.waits, world.time - WAITS + GREETS);
  const on = world.time - r.waits < WAITS;
  he.looks = on ? MOTHER : null;
  return on;
};
/** She has eyes for nobody else until he goes on. */
const looksOn = (world: World, s: LampsData): void => {
  const she = findPerson(world, MOTHER);
  if (!she) return;
  const on = comes(world, s) && s.rounds[LIGHTER]?.lamp === 0;
  if (on) she.looks = LIGHTER;
  // By the well she looks at him too, when it is his turn to talk.
  else if (she.looks === LIGHTER && !s.circle.includes(MOTHER)) she.looks = null;
};

/** Takes the pole out of his hands, and everybody off their round. */
const goHome = (world: World, s: LampsData): void => {
  for (const who of [LIGHTER, MOTHER]) {
    const p = findPerson(world, who);
    if (p?.looks === LIGHTER || p?.looks === MOTHER) p.looks = null;
  }
  for (const who of Object.keys(s.rounds)) {
    const p = findPerson(world, who);
    if (p?.busy !== null) continue;
    p.works = null;
    if (p.tool === POLE) p.tool = p.hammer = null;
  }
  s.rounds = {};
};

const step = (world: World, s: LampsData, p: PersonData, r: Round): void => {
  // Somebody has needed him in between, and he has put it down.
  if (p.who !== HELPER && p.tool !== POLE && r.does === 'lights') r.does = 'fetches';
  const at = spotFor(world, r);
  if (!at || !isAt(p, at) || (r.does === 'lights' && waits(world, s, p, r))) {
    // On their way, or they look up at a helicopter that comes.
    if (r.since !== null) p.works = null;
    if (p.tool === POLE) p.hammer = 'carried';
    r.since = null;
    return;
  }
  r.since ??= world.time;
  const ago = world.time - r.since;
  const then = (does: Round['does'], lamp: number | null = null): void => {
    p.works = p.looks = null;
    if (p.tool === POLE) p.hammer = 'carried';
    Object.assign(r, { does, lamp, since: null });
  };

  const done = (): void => {
    p.works = p.tool = p.hammer = p.looks = null;
    Reflect.deleteProperty(s.rounds, p.who);
    world.emit('lamps:home', { who: p.who, evenings: s.evenings });
  };

  switch (r.does) {
    case 'fills':
      p.works = { does: 'lift', high: TAP, until: Infinity };
      if (ago < FILLS) return;
      if (!fill(world, s, eveningOf(hoursAt(world)), p.who)) {
        goHome(world, s);
        return;
      }
      world.emit('lamps:filled', { who: p.who, evenings: s.evenings });
      then('fetches');
      return;
    case 'fetches': {
      if (ago < TAKES) return;
      const dark = next(s, p.who);
      if (dark === null) {
        done();
        return;
      }
      p.tool = POLE;
      then('lights', dark);
      return;
    }
    case 'returns':
      if (ago >= TAKES) done();
      return;
    case 'lights': {
      const lamp = r.lamp!;
      const kind = onStreet(lamp) ? 'post' : 'stake';
      const very = s.evenings === 1 && p.who === LIGHTER && lamp === 0;
      // The first time he takes it down again at once, and looks at her.
      const smiles = very && s.lit[0] !== null;
      if (smiles) p.works = null;
      else if (kind === 'stake') p.works = { does: 'lift', high: FLAME.stake, until: Infinity };
      else p.works = { does: 'hoist', high: FLAME.post - BELOW, until: Infinity };
      if (kind === 'post') p.hammer = smiles ? 'carried' : null;
      if (ago < KINDLES[kind]) return;
      if (s.lit[lamp] === null) {
        light(world, s, lamp);
        r.count++;
        world.emit('lamps:lit', { lamp, who: p.who, count: r.count, evenings: s.evenings });
      }
      if (very) p.looks = MOTHER;
      if (ago < KINDLES[kind] + (very ? SMILES : LOOKS[kind])) return;
      const dark = late(world) > LATE ? null : next(s, p.who);
      if (dark !== null) then('lights', dark);
      else if (p.who !== HELPER) then('returns');
      else done();
    }
  }
};

/** Ten times a second: whoever is out with a flame gets on with it. */
export const goRound = (world: World): void => {
  const s = world.state(Lamps);
  begin(world, s);
  for (const [who, r] of Object.entries(s.rounds)) {
    const p = findPerson(world, who);
    if (p?.busy === null) step(world, s, p, r);
    else r.since = null;
  }
  looksOn(world, s);
};

/** So many hours have gone by at once. Whoever was out with a flame has been round, and is home. */
export const catchUp = (world: World, hours: number): void => {
  const s = world.state(Lamps);
  const tonight = eveningOf(hoursAt(world));
  const done = late(world) > DUSK + ALL;
  const who = lighter(world);
  goHome(world, s);
  for (
    let evening = Math.max(s.evening + 1, eveningOf(hoursAt(world) - hours));
    evening <= tonight;
    evening++
  )
    if (who && (evening < tonight || done)) fill(world, s, evening, who);
  for (const lamp of s.lit.keys())
    if (s.evening === tonight) light(world, s, lamp, world.time - 60);
    else s.lit[lamp] = null;
};
