import { quatToHeading, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import {
  engage,
  findPerson,
  goTo,
  halt,
  homeOf,
  HURRY,
  letGo,
  WALK,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { Cows, Herd, ORDER, Temper, type Does } from './api.ts';
import { arrives } from './herd.ts';
import { far, inFence, onCommon, wayIn } from './places.ts';
import { loose, slinged, type Slinged } from './sling.ts';

/** Who takes the sling off. */
export const HANDS = 'yara';
const BY = 'cows';
/** She has stood there for so long that she is down, seconds. */
const SETTLES = 1.3;
/** Nobody goes near her under a helicopter: metres from there along the ground, and above it. */
const CLEAR = { away: 22, over: 40 } as const;
/** From the middle of a cow to where somebody stands who undoes what goes under her, and how long that takes. */
const BESIDE = 0.86;
const UNDOES = 5;
/** After so many seconds at the same thing something is in the way, and it gets done all the same. */
const LATE = 90;
/** The sling in her arms. */
const SLING = { kind: 'netting', mass: 16, fragile: 0, condition: 1 } as const;

const windy = (world: World, { body: { p } }: Slinged): boolean => {
  const you = playerAt(world);
  if (!you || you.craft.read.landed || you.craft.wrecked) return false;
  return far(you, p) < CLEAR.away && you.y - p.y < CLEAR.over;
};

/** She stands on grass that will still be there next month. */
export const arrive = (world: World): void => {
  const s = world.state(Cows);
  const one = slinged(world);
  if (!one || s.hand || !loose(one) || one.slung.stood < SETTLES || !onCommon(world, one.body.p)) return;
  const inside = inFence(one.body.p);
  const milk = Math.round(world.get(one.entity, Temper)?.milk ?? 0);
  s.down.push(one.who);
  s.last = { who: one.who, hour: hoursAt(world), milk, inside };
  s.hand = { does: 'comes', since: world.time };
  world.emit('cows:down', { who: one.who, inside, milk });
};

/** On the side of her from which somebody comes. */
const beside = (p: PersonData, { body: { p: at, q } }: Slinged): Point & { heading: number } => {
  const h = quatToHeading(q);
  const [rx, rz] = [Math.cos(h), Math.sin(h)];
  const side = (p.x - at.x) * rx + (p.z - at.z) * rz > 0 ? 1 : -1;
  return {
    ...{ x: at.x + rx * side * BESIDE, z: at.z + rz * side * BESIDE },
    heading: Math.atan2(-rx * side, rz * side),
  };
};

/** The sling is off, and she goes on with the others from where she stands. */
const release = (world: World, one: Slinged): void => {
  const { x, z } = one.body.p;
  const b = arrives(ORDER.indexOf(one.who), x, z, quatToHeading(one.body.q), world.time);
  b.round.push(...wayIn(one.body.p));
  world.use(Herd).all.set(one.who, b);
  world.despawn(one.entity);
  world.state(Cows).sling = null;
  world.emit('cows:loose', { who: one.who });
};

const next = (world: World, does: Does): void => {
  world.state(Cows).hand = { does, since: world.time };
};
/** Ten times a second, from when one has arrived until Yara is at home with the sling. */
export const unsling = (world: World): void => {
  const s = world.state(Cows);
  const me = s.hand;
  if (!me) return;
  const ago = world.time - me.since;
  const one = slinged(world);
  const p = engage(world, HANDS, BY);
  if (ago > LATE) {
    finish(world);
    return;
  }
  if (!p || p.aboard) return;
  switch (me.does) {
    case 'comes': {
      if (!one) return;
      if (windy(world, one)) {
        halt(p, Math.atan2(one.body.p.x - p.x, p.z - one.body.p.z));
        me.since = world.time;
      } else if (goTo(world, p, beside(p, one), HURRY * 0.7)) next(world, 'unties');
      return;
    }
    case 'unties':
      p.works ??= { does: 'lift', high: 0.72, until: Infinity };
      if (ago < UNDOES) return;
      p.works = null;
      p.holds = { ...SLING };
      if (one) release(world, one);
      next(world, 'stows');
      return;
    case 'stows': {
      const home = homeOf(world, p, 'bed');
      if (home && !goTo(world, p, home, WALK)) return;
      away(world, p);
    }
  }
};
const away = (world: World, p: PersonData): void => {
  if (p.holds?.kind === SLING.kind) p.holds = null;
  p.works = null;
  letGo(world, HANDS, BY);
  world.state(Cows).hand = null;
};

/** Hours have gone by, or something is in her way: the sling is where it belongs, and so is the cow. */
export const finish = (world: World): void => {
  const s = world.state(Cows);
  if (!s.hand) return;
  const one = slinged(world);
  if (one) release(world, one);
  const p = findPerson(world, HANDS);
  if (p?.busy === BY) away(world, p);
  s.hand = null;
};
