import { quatToHeading, wrapAngle, type World } from '#kernel/index.ts';
import { hoursAt, isDark } from '#features/clock/api.ts';
import {
  engage,
  findPerson,
  freeAt,
  halt,
  homeOf,
  HURRY,
  indoors,
  letGo,
  locals,
  WALK,
  walkTo,
  type Lodging,
  type PersonData,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { Casper, type CasperData, type Meeting, type Stage } from './api.ts';

const BY = 'casper';
export const TOWN = 'sorrel';
/** Where he stands from now on: beside his mother's stall. */
export const LIVES: Lodging = { place: TOWN, home: 'stall-side', meet: 'stall-end' };

/** Metres from the middle of a helicopter at which nobody has to duck any more, and where one watches from. */
const OUTSIDE = 10.6;
const WATCHES = 5.1;
/** Which way she is from him, seen from where one watches: on the left and half turned away, and he can be seen. */
const HERS = 1.05;
/** She needs a moment before she believes it. */
const STARES = 1.5;
/** Metres between them for a spoon, and for more than a spoon. */
const REACH = 0.86;
const CLOSE = 0.4;
/** Seconds at the meeting place: until the first blow, from blow to blow, and how many there are. */
const FIRST = 1.5;
const AGAIN = 0.46;
const BLOWS = 3;
const HOLDS = 7;
/** They have two years to talk about. Nobody gets them out again before the helicopter is this far away, or it is day. */
const GONE = 600;

type Spot = Readonly<{ x: number; z: number }>;
const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (from: Spot, to: Spot): number => Math.atan2(to.x - from.x, from.z - to.z);
const off = (from: Spot, way: number, metres: number): { x: number; z: number } => ({
  x: from.x + Math.sin(way) * metres,
  z: from.z - Math.cos(way) * metres,
});
const stands = (p: PersonData, at: Spot): boolean => p.way.length === 0 && far(p, at) < 0.3;

const BOTH = ['casper', 'hedda'];
/** Clear of the rotor on the way to her, of everybody who has come to look, and where you can see it. */
const meeting = (world: World, craft: Spot, tail: number, her: Spot): Meeting => {
  const way = toward(craft, her);
  let second: Spot | undefined;
  for (let i = 0; i < 24; i++) {
    const to = way + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26;
    const at = off(craft, to, OUTSIDE);
    if (!freeAt(world, at, 1.6, BOTH)) continue;
    second ??= at;
    // Rather from the side on which the tail is, because that is where you were looking from.
    const side = wrapAngle(tail - to) < 0 ? -1 : 1;
    for (const turn of [0.5, -0.5, 0.85, -0.85]) {
      const from = off(craft, to + side * turn, WATCHES);
      const between = [0, 0.25, 0.5, 0.75].map((k) => ({
        x: from.x + (at.x - from.x) * k,
        z: from.z + (at.z - from.z) * k,
      }));
      if (between.every((p) => freeAt(world, p, 0.6, BOTH)))
        return { ...at, from, toHer: wrapAngle(toward(at, from) + HERS) };
    }
  }
  const at = second ?? off(craft, way, OUTSIDE);
  return { ...at, from: null, toHer: toward(at, her) };
};

/** Everybody else in the street has seen it too. */
const watched = (world: World, by: boolean): void => {
  for (const p of locals(world, TOWN)) if (p.busy === null) p.looks = by ? 'casper' : null;
};

/** He has been gone for two years. She has a spoon in her hand. */
export const reunite = (world: World): void => {
  const s = world.state(Casper);
  const him = findPerson(world, 'casper');
  const her = findPerson(world, 'hedda');
  if (!him || !her) return;
  const since = world.time - s.since;
  const on = (stage: Stage): void => {
    s.stage = stage;
    s.since = world.time;
  };
  const { meet } = s;
  switch (s.stage) {
    case 'apart': {
      if (him.aboard || far(him, world.define(PLACES, TOWN)) > 60) return;
      // Whoever flew him has to let go of him first.
      if (!engage(world, 'casper', BY)) return;
      if (!engage(world, 'hedda', BY)) return;
      const you = playerAt(world);
      const tail = you ? quatToHeading(world.need(you.entity, Body).q) + Math.PI : 0;
      const meet = meeting(world, you ?? him, tail, her);
      s.meet = meet;
      s.blows = 0;
      him.lives = LIVES;
      him.looks = 'hedda';
      her.looks = 'casper';
      her.tool = 'spoon';
      her.hammer = 'carried';
      halt(her, toward(her, him));
      walkTo(world, him, { ...meet, heading: meet.toHer });
      on('near');
      return;
    }
    case 'near': {
      if (!meet) return;
      watched(world, true);
      const before = off(meet, meet.toHer, REACH);
      if (since > STARES && her.way.length === 0 && !stands(her, before))
        walkTo(world, her, { ...before, heading: meet.toHer + Math.PI }, HURRY * 0.85);
      if (him.way.length === 0 && !stands(him, meet)) walkTo(world, him, { ...meet, heading: meet.toHer });
      if (!stands(him, meet) || !stands(her, before)) return;
      // In front of them, where it lights both.
      her.lamp = off(meet, meet.toHer - 0.8, 1.05);
      on('spoon');
      return;
    }
    case 'spoon':
      if (meet) scold(world, s, meet, him, her, since, on);
      return;
    case 'hug':
      if (since > 0.55 && her.hugs === 0) her.hugs = world.time + HOLDS;
      if (since < HOLDS + 1) return;
      watched(world, false);
      her.lamp = null;
      her.hugs = 0;
      her.looks = him.looks = null;
      on('in');
      return;
    case 'in': {
      const door = homeOf(world, { who: 'hedda', lives: her.lives }, 'bed');
      if (!door) return;
      // She does not look round, because she can hear that he is coming.
      for (const [p, late] of [
        [her, 0],
        [him, 1.3],
      ] as const)
        if (since > late && p.way.length === 0 && !indoors(world, p)) walkTo(world, p, door, WALK * 0.92);
      if (!indoors(world, her) || !indoors(world, him)) return;
      him.holds = null;
      him.figure = 'casper-home';
      her.tool = null;
      her.hammer = null;
      s.hours = hoursAt(world);
      on('home');
      return;
    }
    case 'home': {
      if (her.busy !== BY && him.busy !== BY) return;
      const you = playerAt(world);
      const gone = !you || far(you, world.define(PLACES, TOWN)) > GONE;
      if (!gone && isDark(world)) return;
      letGo(world, 'hedda', BY);
      letGo(world, 'casper', BY);
    }
  }
};

/** First the spoon, and he turns so that it does not hit the basket. Then she needs both arms. */
const scold = (
  world: World,
  s: CasperData,
  meet: NonNullable<CasperData['meet']>,
  him: PersonData,
  her: PersonData,
  since: number,
  on: (stage: Stage) => void,
): void => {
  const next = FIRST + s.blows * AGAIN;
  if (s.blows < BLOWS) {
    if (since > FIRST - 0.7) her.hammer = { high: 1.24, next: s.since + next };
    if (since < next) return;
    if (s.blows === 0) halt(him, meet.toHer - Math.PI / 2);
    s.blows++;
    world.emit('casper:spoon', { x: him.x, z: him.z });
    return;
  }
  if (since < next + 0.35) return;
  her.hammer = 'carried';
  walkTo(world, her, { ...off(meet, meet.toHer, CLOSE), heading: meet.toHer + Math.PI }, 0.8);
  on('hug');
};
