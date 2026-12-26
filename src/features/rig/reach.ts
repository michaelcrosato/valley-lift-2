import {
  approach,
  clamp,
  dist3,
  quatToHeading,
  TICK,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { AIRFRAMES, Craft, parkedHeight } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { footprint, hookOf, hookOn, loadOf, type SlungData } from '#features/hook/api.ts';
import {
  freeAt,
  gapTo,
  halt,
  handOf,
  HANGS,
  homeOf,
  HURRY,
  nearSide,
  POLES,
  reachTo,
  TIP,
  walkTo,
  wayTo,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import {
  HIGH,
  letPole,
  rigOff,
  STRETCH,
  STUCK,
  TAKES,
  TOOL,
  type Pole,
  type Task,
  type Wish,
} from './api.ts';
import { arrived, besideRing, far, now, send, STOOPS, toward } from './moves.ts';

/** How high the tip is while somebody only holds on to it. */
const RESTS = 1.9;
/** Before a helicopter is overhead they have it up already. */
const READY = 2.6;
/** From the fork up to the top of the ring. */
const NECK = 0.12;
/** Metres at which the ring is as good as in the hook, and seconds to pick it up, to hang it on the fork, and to pull. */
const TOUCHES = 0.22;
const PICKS = { long: 1, at: 0.6 } as const;
const HANGS_ON = 0.9;
const PULLS = 0.7;
/** Metres from which they hold it up, and how high above the ground. Further off they only look. */
const COMES = { away: 32, high: 26 } as const;
/** Skids lower than this over somebody's head, metres, and what it takes before they come back. */
const DUCKS = { low: 1.42, under: 2.6, back: 1.8 } as const;
/** How fast they follow it, and how fast the pole goes up and down, m/s. */
const STEPS = 1.5;
const RISES = 1.7;
/** Faster than this nobody gets a ring into a hook. */
const STILL = 0.8;
/** Seconds something has to be wrong until they say so, and until they say anything again. Metres from which they do. */
const SAYS = { after: 1.5, again: 5.5, away: 15 } as const;
/** Where they get out of its way to, and how far off it is before they come back, metres. */
const CLEAR = 9;
const GONE = 42;

/** A helicopter in the air with nothing on its hook. */
export interface Above {
  readonly craft: Entity;
  readonly hook: Vec3;
  /** Metres from there to here along the ground, how high the hook is above it, and the skids. */
  readonly away: number;
  readonly high: number;
  readonly skids: number;
  /** m/s along the ground, and up. */
  readonly speed: number;
  readonly climb: number;
}
/** The closest one to a spot. */
export const above = (world: World, at: Point): Above | undefined => {
  let best: Above | undefined;
  const y = world.use(Ground).height(at.x, at.z);
  for (const [craft, c, b] of world.query(Craft, Body)) {
    if (c.wrecked || c.read.landed || loadOf(world, craft)) continue;
    const hook = hookOf(vec3(), world, craft, b);
    if (!hook) continue;
    const away = far(hook, at);
    if (best && best.away <= away) continue;
    const skids = b.p.y - parkedHeight(world.define(AIRFRAMES, c.airframe)) - y;
    best = {
      ...{ craft, hook, away, high: hook.y - y, skids },
      ...{ speed: Math.hypot(b.v.x, b.v.z), climb: b.v.y },
    };
  }
  return best;
};

/** Where their feet are when the tip of the pole is over a spot and they look that way. */
const footAt = (at: Point, heading: number, size = 1): Point & { heading: number } => ({
  x: at.x + Math.sin(heading) * TIP.z * size,
  z: at.z - Math.cos(heading) * TIP.z * size,
  heading,
});
/** Behind them is what they want to hang up. */
const post = (world: World, t: Task, { size }: PersonData): Point & { heading: number } =>
  footAt(t.stand!, toward(world.need(t.load, Body).p, t.stand!), size);

/** Over their shoulder with it, or up. */
const shoulder = (p: PersonData): void => {
  p.tool = TOOL;
  p.hammer = 'carried';
  p.works = null;
};
const raise = (p: PersonData, high: number): void => {
  p.tool = TOOL;
  p.hammer = null;
  p.works = { does: 'hoist', high, until: 0 };
};

/** Out from under it, to either side: whichever is nearer and free. */
const aside = (world: World, p: PersonData, craft: Entity): Point => {
  const { p: at, q } = world.need(craft, Body);
  const h = quatToHeading(q);
  const side = nearSide(world.need(craft, Body), p);
  const spots = [side, -side].map((s) => ({
    x: at.x + Math.cos(h) * s * 3.8,
    z: at.z + Math.sin(h) * s * 3.8,
  }));
  return spots.find((s) => freeAt(world, s, 0.4, [p.who])) ?? spots[0]!;
};
/** Well away from what is about to be pulled into the air, and not where it is about to be pulled to. */
const wayOut = (world: World, t: Task, p: PersonData, craft: Entity): Point => {
  const stand = t.stand!;
  const load = toward(stand, world.need(t.load, Body).p);
  const nose = quatToHeading(world.need(craft, Body).q);
  const home = homeOf(world, p) ?? stand;
  let best: Point = p;
  let least = Infinity;
  for (let i = 0; i < 16; i++) {
    const h = (i / 16) * 2 * Math.PI;
    const at = { x: stand.x + Math.sin(h) * CLEAR, z: stand.z - Math.cos(h) * CLEAR };
    if (!freeAt(world, at, 0.5, [p.who])) continue;
    let long = 0;
    let from: Point = p;
    for (const q of wayTo(world, p, at)) {
      long += far(from, q);
      from = q;
    }
    const cost =
      long + 9 * Math.max(0, Math.cos(h - load)) + 5 * Math.max(0, Math.cos(h - nose)) + 0.3 * far(at, home);
    if (cost < least) [best, least] = [at, cost];
  }
  return best;
};

/** What the pilot would have to do for it to come right, and by how much. */
const wish = (world: World, stand: Point, c: Above): { what: Wish; by: number } | undefined => {
  const heading = quatToHeading(world.need(c.craft, Body).q);
  const own = toSite({ x: c.hook.x, z: c.hook.z, heading }, stand.x, stand.z);
  if (c.away > STRETCH) {
    const { v } = world.need(c.craft, Body);
    const comes = ((stand.x - c.hook.x) * v.x + (stand.z - c.hook.z) * v.z) / c.away;
    if (comes > 0.5) return undefined;
    return Math.abs(own.x) > Math.abs(own.z)
      ? { what: own.x > 0 ? 'right' : 'left', by: Math.abs(own.x) }
      : { what: own.z < 0 ? 'ahead' : 'back', by: Math.abs(own.z) };
  }
  if (c.high > HIGH[1]) return c.climb < -0.2 ? undefined : { what: 'lower', by: c.high - HIGH[1] };
  if (c.high < HIGH[0]) return c.climb > 0.2 ? undefined : { what: 'higher', by: HIGH[0] - c.high };
  return c.speed > STILL ? { what: 'still', by: c.speed } : undefined;
};
/** It is said once it has been wrong for a while, and not over and over. */
const calls = (world: World, t: Task, c: Above | undefined): void => {
  const w = c && c.away < SAYS.away ? wish(world, t.stand!, c) : undefined;
  if (!c || !w) {
    delete t.wish;
    return;
  }
  if (t.wish?.what !== w.what) t.wish = { what: w.what, since: world.time };
  if (world.time - t.wish.since < SAYS.after || world.time - (t.told ?? -Infinity) < SAYS.again) return;
  t.told = world.time;
  world.emit('rig:wants', { who: t.who, load: t.load, craft: c.craft, what: w.what, by: w.by });
};

/** What somebody with a pole does as long as no helicopter stands where they could kneel beside it. Ten times a second. */
export const reachUp = (world: World, t: Task, p: PersonData, slung: SlungData, pole: Pole): void => {
  const since = world.time - t.since;
  const has = pole.has === p.who;
  t.craft = t.does === 'clears' ? t.craft : null;
  switch (t.does) {
    case 'waits':
    case 'brings':
    case 'hooks':
    case 'up':
      p.hand = null;
      if (has) now(world, t, 'plants');
      else if (far(pole, t.stand!) > 0.3 && !slung.held) now(world, t, 'fetches');
      else now(world, t, slung.held ? 'lifts' : 'goes');
      break;
    case 'fetches': {
      if (!has) {
        const at = footAt(pole, toward(p, pole), p.size);
        if (far(p, at) > 0.6) {
          if (p.way.length === 0) send(world, p, at, HURRY * 0.8);
          break;
        }
        // Both hands on it, and out of the ground.
        halt(p, toward(p, pole));
        pole.has = p.who;
        raise(p, STUCK);
        t.since = world.time;
      } else if (since >= PULLS) now(world, t, 'plants');
      break;
    }
    case 'plants': {
      const at = post(world, t, p);
      if (!arrived(p, at)) {
        if (p.works) shoulder(p);
        send(world, p, at, HURRY * 0.8);
        t.since = world.time;
        break;
      }
      halt(p, at.heading);
      if (!p.works) raise(p, RESTS);
      if (since < PULLS) break;
      letPole(p, pole);
      Object.assign(pole, { x: t.stand!.x, z: t.stand!.z });
      if (slung.craft === null) now(world, t, 'waits');
      else rigOff(world, t.load);
      break;
    }
    case 'goes': {
      const at = besideRing(world, p, t.load, slung);
      if (!arrived(p, p.way.at(-1) ?? at) || far(p, slung.ring) > STOOPS + 0.15) {
        if (p.way.length === 0) send(world, p, at, HURRY * 0.8);
        break;
      }
      halt(p, toward(p, slung.ring));
      now(world, t, 'picks');
      break;
    }
    case 'picks':
      if (since >= PICKS.at && !slung.held) {
        slung.held = true;
        world.emit('rig:took', { who: t.who, load: t.load });
      }
      if (since >= PICKS.long) now(world, t, 'lifts');
      break;
    case 'lifts': {
      // The pole may be somewhere else since a helicopter has stood here.
      const at = has ? post(world, t, p) : footAt(pole, toward(world.need(t.load, Body).p, pole), p.size);
      if (!arrived(p, at)) {
        send(world, p, at, HURRY * 0.72);
        break;
      }
      halt(p, at.heading);
      if (has) raise(p, RESTS);
      now(world, t, has ? 'holds' : 'hangs');
      break;
    }
    case 'hangs':
      if (since < HANGS_ON) break;
      p.hand = null;
      pole.has = p.who;
      raise(p, STUCK);
      now(world, t, 'holds');
      break;
    case 'holds': {
      const c = above(world, t.stand!);
      calls(world, t, c);
      if (!c || c.away > DUCKS.under || c.skids > DUCKS.low) break;
      shoulder(p);
      walkTo(world, p, aside(world, p, c.craft), 3.2);
      now(world, t, 'dodges');
      world.emit('rig:wants', {
        who: t.who,
        load: t.load,
        craft: c.craft,
        what: 'higher',
        by: DUCKS.back - c.skids,
      });
      t.told = world.time;
      break;
    }
    case 'dodges': {
      const c = above(world, t.stand!);
      if (p.way.length > 0) break;
      if (c && c.away < 9 && c.skids < DUCKS.back) p.face = toward(p, c.hook);
      else if (since > 1.2) now(world, t, 'lifts');
      break;
    }
    case 'clears': {
      if (slung.craft === null) {
        now(world, t, 'waits');
        break;
      }
      if (p.way.length > 0) break;
      const at = world.get(slung.craft, Body)?.p;
      if (at) p.face = toward(p, at);
      if (since > 2 && (!at || far(at, t.stand!) > GONE)) now(world, t, 'plants');
      break;
    }
  }
};

/** Where the ring is while the pole is over their shoulder, for somebody 1.76 m tall. */
const BORNE: Vec3 = { x: 0.2, y: 1.19 + 0.68 * POLES[TOOL]!, z: -0.27 + 0.73 * POLES[TOOL]! };

/** The hook is within reach: they follow it with feet and hands, until the ring has been at it for long enough. */
const follow = (world: World, t: Task, p: PersonData, slung: SlungData, y: number): void => {
  const stand = t.stand!;
  const size = p.size ?? 1;
  const c = above(world, stand);
  const over = c !== undefined && c.away < STRETCH + 0.8;
  if (c && c.away > 4 && c.away < 60) p.face = toward(stand, c.hook);
  // Their feet are where the tip is over the spot, or as close to the hook as they go.
  const k = over ? Math.min(1, STRETCH / Math.max(c.away, 1e-3)) : 0;
  const to = footAt(
    { x: stand.x + ((c?.hook.x ?? 0) - stand.x) * k, z: stand.z + ((c?.hook.z ?? 0) - stand.z) * k },
    p.heading,
    size,
  );
  const gap = far(to, p);
  const step = Math.min(gap, STEPS * TICK);
  if (gap > 1e-3) {
    const next = { x: p.x + ((to.x - p.x) / gap) * step, z: p.z + ((to.z - p.z) / gap) * step };
    const wall = footprint(world, t.load);
    if (gapTo(wall, next) > 0.35 || gapTo(wall, next) > gapTo(wall, p)) Object.assign(p, next);
  }
  const [least, most] = [HIGH[0] - NECK, HIGH[1] - NECK];
  const want = over
    ? clamp(c.hook.y - y - NECK, least, most)
    : c && c.away < COMES.away && c.high < COMES.high
      ? READY
      : RESTS;
  if (p.works) p.works.high = approach(p.works.high, want, RISES * TICK);
  const high = p.works?.high ?? RESTS;
  const tip = handOf(p, y, { x: TIP.x, y: 0, z: TIP.z });
  slung.ring = { x: tip.x, y: y + high + NECK, z: tip.z };
  const touches = c !== undefined && dist3(slung.ring, c.hook) < TOUCHES && c.speed < STILL * 1.5;
  t.on = clamp((t.on ?? 0) + (touches ? TICK : -1.5 * TICK), 0, TAKES);
  if (!c || t.on < TAKES || !hookOn(world, c.craft, t.load)) return;
  t.on = 0;
  t.craft = c.craft;
  world.emit('rig:on', { who: t.who, load: t.load, craft: c.craft });
  shoulder(p);
  walkTo(world, p, wayOut(world, t, p, c.craft), 3);
  now(world, t, 'clears');
};

/** What their hands do meanwhile, every tick: nothing in them jumps. */
export const poleHands = (world: World, t: Task, p: PersonData, slung: SlungData | undefined): void => {
  const y = p.y ?? world.use(Ground).height(p.x, p.z);
  const size = p.size ?? 1;
  if (t.does === 'lifts' && !p.tool) reachTo(p, HANGS);
  if (t.does === 'hangs') reachTo(p, { x: TIP.x, y: (STUCK + NECK) / size, z: TIP.z }, 2.6);
  // Up out of the ground with it, and down into it.
  if (p.works && t.does === 'fetches') p.works.high = approach(p.works.high, RESTS, 0.5 * TICK);
  if (p.works && t.does === 'plants') p.works.high = approach(p.works.high, STUCK, 0.5 * TICK);
  if (!slung?.held) return;
  if (t.does === 'holds') follow(world, t, p, slung, y);
  else {
    const to = p.tool ? handOf(p, y, BORNE) : handOf(p, y);
    const away = dist3(slung.ring, to);
    const k = away > 1e-3 ? Math.min(1, (7 * TICK) / away) : 1;
    slung.ring = {
      x: slung.ring.x + (to.x - slung.ring.x) * k,
      y: slung.ring.y + (to.y - slung.ring.y) * k,
      z: slung.ring.z + (to.z - slung.ring.z) * k,
    };
  }
};
