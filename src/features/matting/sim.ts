import { defineSim, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/clock/api.ts';
import { Craft, mine } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Mend } from '#features/mend/api.ts';
import { book, HOME } from '#features/outfit/api.ts';
import { asleep, engage, findPerson, halt, HURRY, letGo, walkTo } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt } from '#features/places/api.ts';
import '#features/radio/api.ts';
import { remark } from '#features/talk/api.ts';
import { Matting, padOf, struckAt } from './api.ts';
import { spotOn, STRUCK, tear, type Loose } from './sheets.ts';

const BY = 'matting';
/** Pegs, for each sheet, cr. */
const PEGS = 3;
/** Metres a sheet goes down with every blow. The last bit of it goes at once. */
const BLOW = 0.032;
const LAST = 0.03;
/** Metres from the sheet to whoever hammers it down. */
const BESIDE = 0.62;
/** Nobody kneels on the pad while a rotor turns faster than this, radians a second, or while one is about to come in. */
const SLOW = 1;
const NEAR = 70;
/** Seconds a helicopter has stood there first. Whatever is on board comes before the pad. */
const WAITS = 9;

/** Nothing that turns, blows or is about to land. */
const quiet = (world: World): boolean => {
  const pad = padOf(world);
  for (const [, c, b] of world.query(Craft, Body)) {
    if (Math.hypot(b.p.x - pad.x, b.p.z - pad.z) > NEAR) continue;
    if (c.wrecked || !c.read.landed || c.read.landedFor < WAITS || c.rotor.speed > SLOW || c.engine !== 'off')
      return false;
  }
  return true;
};

const stop = (world: World): void => {
  const s = world.state(Matting);
  if (!s.job) return;
  letGo(world, s.job.who, BY);
  s.job = null;
};

/** Where they stand to hammer one down: beside it, on the side away from the middle of the pad. */
const standing = (world: World, l: Loose): { x: number; z: number } => {
  const [a, b] = [spotOn(l, STRUCK, BESIDE, 0), spotOn(l, STRUCK, -BESIDE, 0)];
  const at = Math.hypot(a.x, a.z) > Math.hypot(b.x, b.z) ? a : b;
  return fromSite(padOf(world), at.x, at.z);
};

/** Whoever looks after things there takes the nearest one. */
const look = (world: World): void => {
  const s = world.state(Matting);
  if (s.loose.length === 0 || world.state(Mend).job || !quiet(world)) return;
  const who = padOf(world).mends;
  if (who === undefined || asleep(world, who)) return;
  const p = engage(world, who, BY);
  if (!p) return;
  if (p.aboard) {
    letGo(world, who, BY);
    return;
  }
  const far = (l: Loose): number => {
    const at = standing(world, l);
    return Math.hypot(at.x - p.x, at.z - p.z);
  };
  const next = s.loose.reduce((a, b) => (far(b) < far(a) ? b : a));
  p.hammer = 'carried';
  s.job = { who, sheet: next.sheet, next: 0 };
};

const flat = (world: World, l: Loose, who: string): void => {
  const s = world.state(Matting);
  s.loose = s.loose.filter((o) => o !== l);
  book(world, -PEGS, 'matting.ledger');
  world.emit('matting:flat', { who, left: s.loose.length });
};

const work = (world: World): void => {
  const s = world.state(Matting);
  const { job } = s;
  if (!job) {
    look(world);
    return;
  }
  const l = s.loose.find((o) => o.sheet === job.sheet);
  const p = findPerson(world, job.who);
  if (!l || !p || !quiet(world)) {
    stop(world);
    return;
  }
  const stand = standing(world, l);
  if (Math.hypot(p.x - stand.x, p.z - stand.z) > 0.15) {
    p.hammer = 'carried';
    const end = p.way.at(-1);
    if (!end || Math.hypot(end.x - stand.x, end.z - stand.z) > 0.1) walkTo(world, p, stand, HURRY * 0.7);
    return;
  }
  const struck = struckAt(l);
  const at = fromSite(padOf(world), struck.x, struck.z);
  const face = Math.atan2(at.x - p.x, p.z - at.z);
  halt(p, face);
  if (Math.abs(wrapAngle(face - p.heading)) > 0.2) return;
  const { time } = world;
  const rng = world.rng('matting');
  // Down on her heels first, and a look at how it lies.
  if (typeof p.hammer !== 'object' || !p.hammer) job.next = time + 1.3;
  else if (time >= job.next) {
    l.high -= BLOW * (0.7 + 0.6 * rng.next());
    const y = world.use(Ground).height(at.x, at.z);
    const done = l.high < LAST;
    world.emit('matting:blow', {
      sheet: l.sheet,
      high: done ? 0 : l.high,
      x: at.x,
      y: y + struck.y,
      z: at.z,
    });
    if (done) {
      flat(world, l, job.who);
      stop(world);
      return;
    }
    job.next = time + 0.52 + 0.1 * rng.next() + (rng.next() < 0.2 ? 0.9 : 0);
  }
  p.hammer = { high: struck.y, next: job.next };
};

const stillLoose = (world: World): boolean => world.state(Matting).loose.length > 0;
const camp = { who: 'dagny', urgency: 'chat' } as const;

/** Land hard on the pad at the camp and its steel sheets come off their pegs. Somebody has to hammer them down again. */
export default defineSim({
  id: 'matting',
  requires: ['flight', 'people', 'places', 'outfit', 'ground', 'clock', 'mend', 'talk', 'larkspur'],
  states: [Matting],
  content: [
    SIGHTS.entry('matting', (world) => {
      const { job, loose } = world.state(Matting);
      const l = job && loose.find((o) => o.sheet === job.sheet);
      return l ? { ...standing(world, l), idle: true as const } : undefined;
    }),
    remark('matting.first', {
      on: 'matting:loose',
      ...{ who: 'dagny', once: true, after: 2.2, urgency: 'next' },
      when: [(_, { many }) => many < 4],
    }),
    remark('matting.again', {
      on: 'matting:loose',
      ...{ ways: 4, every: 300, after: 2.2, ...camp },
      when: [stillLoose],
    }),
    remark('matting.many', {
      on: 'matting:loose',
      ...{ ways: 2, every: 300, after: 2.2, ...camp },
      when: [(_, { many }) => many >= 4, stillLoose],
      params: (world) => ({ count: world.state(Matting).loose.length }),
    }),
    remark('matting.flat', {
      on: 'matting:flat',
      ...{ ways: 3, every: 400, after: 1.2, ...camp },
      when: [(_, { left }) => left === 0],
    }),
  ],
  systems: [{ id: 'matting.work', phase: 'story', every: 0.05, run: work }],
  on: {
    'flight:touchdown'(e, world) {
      const body = world.get(e.craft, Body);
      if (!body || !mine(world, e) || placeAt(world, body.p.x, body.p.z) !== HOME) return;
      const pad = padOf(world);
      const at = toSite(pad, body.p.x, body.p.z);
      if (Math.max(Math.abs(at.x), Math.abs(at.z)) > 8) return;
      const s = world.state(Matting);
      const more = tear(at, e, s.loose, world.rng('matting'));
      if (more.length === 0) return;
      s.loose.push(...more);
      const near = struckAt(more[0]!);
      const spot = fromSite(pad, near.x, near.z);
      const y = world.use(Ground).height(spot.x, spot.z) + near.y;
      world.emit('matting:loose', { many: more.length, speed: e.speed, x: spot.x, y, z: spot.z });
    },
    // Nobody leaves them like that because the pilot has fallen asleep.
    'clock:passed'(_, world) {
      const s = world.state(Matting);
      const who = padOf(world).mends;
      if (s.loose.length === 0 || who === undefined || findPerson(world, who)?.aboard) return;
      stop(world);
      for (const l of [...s.loose]) flat(world, l, who);
    },
  },
});
