import { approach, lerp, smoothstep, type World } from '#kernel/index.ts';
import { findPerson, RUNG, type PersonData, type Point } from '#features/people/api.ts';
import { raise } from '#features/telegraph/api.ts';
import { Lineside, type LinesideData } from './api.ts';
import { inCamp, SEAT } from './camp.ts';
import { push } from './cart.ts';
import { shareOf, shove, SLIDES, vigour } from './steps.ts';
import { onLadder, stopAt } from './stops.ts';
import { barOf, BELOW, goal, HE, raising } from './work.ts';

/** How fast he goes up a ladder, and down, m/s. */
const CLIMBS = 0.62;
/** How high his hands are while he pushes the upper half of the ladder up, and while he then lets it lean on the pole. */
const shoves = (share: number): number => {
  const k = share / SLIDES;
  return k >= 1 ? 1.3 : 1.18 + 0.58 * shove(k).hands;
};

/** How fast the cart goes. Nobody misses it in a saved game. */
const paces = new WeakMap<LinesideData, number>();

const lifts = (p: PersonData, high: number): void => {
  if (p.works?.does === 'lift') p.works.high = high;
  else p.works = { does: 'lift', high, until: Infinity };
};
const put = (p: PersonData, { x, z }: Point): void => {
  p.x = x;
  p.z = z;
};
/** Moves somebody so many metres closer to a spot, and tells how far off it they were. */
const nears = (p: PersonData, at: Point, step: number): number => {
  const off = Math.hypot(at.x - p.x, at.z - p.z);
  const t = Math.min(1, step / Math.max(off, 1e-6));
  put(p, { x: lerp(p.x, at.x, t), z: lerp(p.z, at.z, t) });
  return off;
};

/** What goes on between one decision and the next: he and what is in his hands move evenly. */
export const move = (world: World, dt: number): void => {
  const s = world.state(Lineside);
  const p = findPerson(world, HE);
  if (!s.cart || p?.busy !== 'lineside') return;
  const quick = vigour(world, s);
  if (s.held) s.since += dt;
  else s.since -= dt * (quick - 1);
  const share = shareOf(world, s);
  const climb = (to: number): void => {
    const { ladder } = stopAt(world, s.pole!);
    p.climbs ??= 0;
    const at = onLadder(ladder, p.climbs);
    // The first step brings him close to it.
    const off = nears(p, at, CLIMBS * quick * dt);
    p.y = at.y;
    if (off < 0.05 && !s.held) p.climbs = approach(p.climbs, to, CLIMBS * quick * dt);
  };
  /** One step closer to the ladder while he stands it up, and one back when he takes it down. */
  const steps = (near: number): void => {
    const { back, stand } = stopAt(world, s.pole!).ladder;
    put(p, { x: lerp(back.x, stand.x, near), z: lerp(back.z, stand.z, near) });
  };
  switch (s.does) {
    case 'rolls': {
      const to = goal(world, s);
      if (!to) return;
      const pace = s.held ? 0 : push(s.cart, to, paces.get(s) ?? 0, dt * quick);
      paces.set(s, pace);
      const bar = barOf(s);
      put(p, bar);
      p.heading = p.face = bar.heading;
      return;
    }
    case 'raises': {
      const { x, z, heading, high, share: up } = raising(world, s.pole!, world.time - s.since);
      put(p, { x, z });
      p.face = heading;
      lifts(p, high);
      if (!s.held) raise(world, s.pole!, Math.min(0.9999, Math.max(1e-4, up)));
      return;
    }
    case 'takes':
      lifts(p, 1.06 + 0.4 * smoothstep(0.3, 1, share));
      return;
    case 'leans':
      steps(smoothstep(0.5, 1, share));
      lifts(p, 1.35 + 0.35 * share);
      return;
    case 'slides':
      lifts(p, shoves(share));
      return;
    case 'lowers':
      if (p.way.length === 0) lifts(p, shoves(1 - share));
      return;
    case 'lifts':
      steps(1 - smoothstep(0, 0.5, share));
      lifts(p, 1.7 - 0.35 * share);
      return;
    case 'stows':
      lifts(p, 1.46 - 0.4 * smoothstep(0, 0.7, share));
      return;
    case 'climbs':
      climb(stopAt(world, s.pole!).ladder.most);
      return;
    case 'steps':
      climb(stopAt(world, s.pole!).ladder.most - BELOW * RUNG);
      return;
    case 'marks':
      // Round the pole, and a knot.
      lifts(p, 1.5 + 0.05 * Math.sin((world.time - s.since) * 5));
      return;
    case 'descends':
      climb(0);
      if (p.climbs === 0 && !s.held) p.climbs = p.y = null;
      return;
    case 'lights':
      // Stone by stone, then the wood.
      if (p.works) lifts(p, 0.3 + 0.09 * Math.sin((world.time - s.since) * 2.6));
      return;
    case 'rests':
      if (p.rests === 'sits') nears(p, inCamp(s.camp!, SEAT), 0.8 * dt);
      return;
    default:
  }
};
