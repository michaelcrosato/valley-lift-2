import {
  approach,
  clamp,
  dampAngle,
  defineSim,
  lerp,
  wrapAngle,
  type Entity,
  type World,
} from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/clock/api.ts';
import { AIRFRAMES, Craft, type Cabin, type CraftData } from '#features/flight/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { placeAt, PLACES } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import {
  asleep,
  braves,
  CAREFUL,
  ERRANDS,
  freeAt,
  habit,
  halt,
  homeOf,
  housed,
  HURRY,
  indoors,
  leave,
  lookout,
  nearSide,
  PEOPLE,
  Person,
  rainwear,
  sendHome,
  stepOf,
  WALK,
  walkTo,
  wayTo,
  weigh,
  type Errand,
  type PersonData,
  type Someone,
} from './api.ts';
import { goAlong } from './deck.ts';
import type { Point } from './route.ts';

/** How far off people hear a helicopter and come to meet it, metres. In bed, some hear it sooner than others. */
const HEARD = 550;
const WAKES = [230, 480] as const;
/** Nearer than this under a rotor in the air, everybody runs. They see where it will be in a moment, seconds and metres. */
const BLOWN = 9.5;
const AHEAD = { time: 1, most: 7 } as const;
/** Whoever keeps watch sees one come from as far as this. */
const WATCHED = 700;
/** Nobody walks further than this. They wait for a lift. */
const FAR = 350;
/** So hard has it to rain before anybody minds, and so many seconds after that they believe that it is over. */
const MINDS = 0.1;
const TRUSTS = 14;
/** So low and so close to a place, a helicopter is about to land, and whoever has a coat goes out to it. Metres. */
const LANDS = [45, 150] as const;
/** Further off than this nobody sees how somebody puts a coat on. */
const UNSEEN = 170;
/** Seconds to climb in or out. Onto the edge of the floor it is a hop, and from there back to the seat one slides. */
const CLIMB = 2.4;
const HOP = 1.5;
const SLIDES = 1.4;
/** Nobody steps down further than that, metres. */
const FALLS = 0.8;
/** How fast somebody turns with something wide at their side, radians a second. */
const WIDE = 1.1;

const between = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);

/** It stands and nobody is about to pull it into the air. */
const settled = (c: CraftData): boolean => c.read.landed && c.read.landedFor > 1 && !c.wrecked;

const arrive = (world: World, who: string, someone: Someone): void => {
  const { name, figure, size, mass, manner, lives, holds } = someone;
  const at = homeOf(world, { who, lives }, asleep(world, who) ? 'bed' : 'home');
  if (!at) throw new Error(`There is no such spot for "${who}": ${JSON.stringify(lives)}`);
  const { x, y, z, heading } = at;
  world.add(world.spawn(), Person, {
    who,
    name,
    figure,
    mass,
    ...(size !== undefined && { size }),
    ...(manner && { manner }),
    lives,
    holds: holds ? { ...holds, condition: 1 } : null,
    x,
    y,
    z,
    heading,
    x0: x,
    z0: z,
    way: [],
    face: heading,
    waves: 0,
    hugs: 0,
    lamp: null,
    beacon: false,
    up: 0,
    wet: 0,
    coated: false,
    looks: null,
    pace: WALK,
    busy: null,
    push: false,
    hammer: null,
    tool: null,
    works: null,
    hand: null,
    climbs: null,
    rests: null,
    order: null,
    aboard: null,
  });
};

/** Everybody who should be somewhere in the valley and is not there yet. */
const settle = (world: World): void => {
  const here = new Set([...world.query(Person)].map(([, p]) => p.who));
  for (const [who, someone] of world.content(PEOPLE)) if (!here.has(who)) arrive(world, who, someone);
};

const errand = (world: World, p: PersonData): Errand | undefined => {
  let idle: Errand | undefined;
  for (const find of world.content(ERRANDS).values()) {
    const at = find(world, p);
    // Whoever lives somewhere else for now does not set out for it on foot.
    if (!at || between(p, at) > FAR) continue;
    if (!at.idle) return at;
    idle ??= at;
  }
  return idle;
};

const soon = ({ x, z, v }: Point & { readonly v: Point }): Point => {
  const k = Math.min(AHEAD.time, AHEAD.most / Math.max(0.01, Math.hypot(v.x, v.z)));
  return { x: x + v.x * k, z: z + v.z * k };
};

/** The quickest way out from under a rotor that does not end in a wall, and does not lead past under it. */
const refuge = (world: World, p: PersonData, low: Point): Point | undefined => {
  const now = between(p, low);
  const off = now > 0.5 ? toward(low, p) : 0;
  let best: Point | undefined;
  let least = Infinity;
  for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
    const h = off + turn;
    const at = { x: low.x + Math.sin(h) * (BLOWN + 4), z: low.z - Math.cos(h) * (BLOWN + 4) };
    if (!freeAt(world, at, 0.4, [p.who])) continue;
    let long = 0;
    let from: Point = p;
    for (const q of wayTo(world, p, at)) {
      long += between(from, q) + 4 * Math.max(0, now - between(q, low));
      from = q;
    }
    if (long < least) [best, least] = [at, long];
  }
  return best;
};

/** What people do when nobody has asked them for anything. */
const think = (world: World): void => {
  const crafts = [...world.query(Craft, Body)].map(([, craft, { p, v }]) => ({ craft, v, x: p.x, z: p.z }));
  for (const [, p] of world.query(Person)) {
    const near = crafts.reduce<(typeof crafts)[number] | undefined>(
      (best, c) => (!best || between(c, p) < between(best, p) ? c : best),
      undefined,
    );
    const away = near ? between(near, p) : Infinity;
    if (rainAt(world, p.x, p.z) > MINDS) p.wet = world.time + TRUSTS;
    const wet = p.wet > world.time;
    const { coat, umbrella, stays = false } = rainwear(world, p.who);
    const dressed = wet && coat !== undefined;
    // The peg is at the back, not on the door.
    if (p.coated !== dressed && (away > UNSEEN || (p.way.length === 0 && indoors(world, p))))
      p.coated = dressed;
    if (p.busy !== null || p.deck) continue;
    if (p.aboard) {
      if (p.order === null) leave(p);
      continue;
    }
    if ('y' in p.lives) {
      p.face = near && away < WATCHED ? toward(p, near) : p.lives.heading;
      continue;
    }
    const place = world.content(PLACES).get(p.lives.place);
    const late = asleep(world, p.who) && p.up <= world.time;
    const heard = late ? lerp(...WAKES, habit(p.who)) : HEARD;
    const hears = near !== undefined && place !== undefined && between(near, place) < heard;
    // Nobody waits in the rain for a helicopter that is still in the air, unless they like it.
    const fetches = dressed && !p.coated;
    const lands =
      near !== undefined &&
      place !== undefined &&
      near.craft.read.height < LANDS[0] &&
      between(near, place) < LANDS[1];
    const covered = !wet || stays || (lands && (dressed || umbrella === true));
    const comes = hears && covered && !fetches;
    // What they are out for keeps them there, also in rain if they have something against it.
    const own = errand(world, p);
    const keeps =
      own !== undefined &&
      (!late || own.wakes === true) &&
      (own.stays === true || !comes) &&
      (own.soaks === true || braves(world, p, own));
    // Where they come to, unless they would rather not be seen.
    const goal = keeps
      ? own
      : homeOf(
          world,
          p,
          comes && p.lives.meet !== undefined
            ? 'meet'
            : late || fetches
              ? 'bed'
              : wet && !stays
                ? 'dry'
                : 'home',
        );
    const low = near && !near.craft.read.landed && near.craft.read.height < 16 ? soon(near) : undefined;
    // Under a roof it is only noise.
    if (low && between(p, low) < BLOWN && !housed(world, p)) {
      const end = p.way.at(-1);
      if (end && between(end, low) >= BLOWN + 2) continue;
      const to = refuge(world, p, low);
      if (to) walkTo(world, p, to, 3.4);
      else halt(p, toward(p, low));
      continue;
    }
    if (!goal || between(p, goal) > FAR) {
      if (near && away < 95) p.face = toward(p, near);
      continue;
    }
    // Nobody turns their back on it, except in a queue once it stands.
    const watches = near && away < 95 && !(keeps && near.craft.read.landed);
    const face = watches ? toward(p, near) + (keeps && own.shields ? Math.PI : 0) : goal.heading;
    if (low && between(goal, low) < BLOWN + 1.5) halt(p, face);
    else if (between(p, goal) < (keeps ? 0.15 : 0.4)) {
      // Whoever was on their way to somewhere else stops here.
      if (p.way.length === 0 || between(p.way.at(-1)!, goal) > 0.5) halt(p, face);
    } else if (between(p.way.at(-1) ?? p, goal) > (keeps ? 0.1 : 0.3))
      walkTo(world, p, goal, !keeps && (comes || wet) ? HURRY * 0.7 : p.holds?.wide ? CAREFUL : WALK);
  }
};

/** Whoever keeps a lookout sits in the left-hand door, and everybody else uses the other one then. */
const sideFor = (
  world: World,
  e: Entity,
  p: PersonData,
  body: BodyData,
  to: Point,
  open?: -1 | 0 | 1,
): -1 | 1 => {
  const keeps = lookout(world, e);
  if (keeps) return keeps === p ? -1 : 1;
  return open === -1 || open === 1 ? open : nearSide(body, to);
};

/** Somebody who was told to get in: over to the door, and up. */
const goAboard = (world: World, p: PersonData, e: Entity, watch: boolean): void => {
  const craft = world.get(e, Craft);
  const body = world.get(e, Body);
  const cabin = craft && world.define(AIRFRAMES, craft.airframe).cabin;
  if (!craft || !body || !cabin || (watch && !cabin.watch)) return;
  if (!settled(craft)) {
    halt(p, toward(p, body.p));
    return;
  }
  // The door that is open already, or the one on their side.
  const open = Object.entries(craft.doors).find(([what, by]) => what !== 'people' && by !== 0)?.[1];
  const side = sideFor(world, e, p, body, p, open);
  const step = stepOf(body, cabin, side);
  if (between(p, step) > 0.3) {
    if (between(p.way.at(-1) ?? p, step) > 0.25) walkTo(world, p, step, HURRY * 0.75);
    return;
  }
  const seat = watch ? NO_SEAT : freeSeat(world, e, cabin);
  if (seat === undefined) return;
  halt(p);
  p.aboard = { craft: e, seat, side, inside: 0, ...(watch && { watch: { out: true, at: 1 } }) };
  weigh(world, e);
};
/** What a lookout sits on is none of the seats for passengers. */
const NO_SEAT = -1;
const freeSeat = (world: World, e: Entity, { seats }: Cabin): number | undefined => {
  const taken = new Set<number>();
  for (const [, q] of world.query(Person)) if (q.aboard?.craft === e) taken.add(q.aboard.seat);
  const seat = seats.findIndex((_, i) => !taken.has(i));
  return seat < 0 ? undefined : seat;
};

/** Whoever has come to meet a craft and stands nearest to it. People get out on their side. */
const waiting = (world: World, at: Point): Point | undefined => {
  let best: PersonData | undefined;
  for (const [, p] of world.query(Person))
    if (
      !p.aboard &&
      between(p, at) < 40 &&
      !housed(world, p) &&
      (!best || between(p, at) < between(best, at))
    )
      best = p;
  return best;
};

/** On their way through the door, or along for the ride. */
const ride = (world: World, p: PersonData, a: NonNullable<PersonData['aboard']>, dt: number): void => {
  const craft = world.get(a.craft, Craft);
  const body = world.get(a.craft, Body);
  const cabin = craft && world.define(AIRFRAMES, craft.airframe).cabin;
  if (!craft || !body || !cabin) {
    p.aboard = null;
    return;
  }
  p.x = body.p.x;
  p.z = body.p.z;
  p.y = null;
  const { watch } = a;
  const climb = watch ? HOP : CLIMB;
  if (watch && a.inside >= 1) {
    const out = watch.out || (p.order?.to === 'leave' && settled(craft));
    watch.at = approach(watch.at, out ? 1 : 0, dt / SLIDES);
  }
  if (p.order?.to !== 'leave') {
    if (a.inside >= 1) return;
    a.inside = clamp(a.inside + dt / climb, 0, 1);
    if (a.inside < 1) return;
    p.order = null;
    world.emit('people:boarded', { who: p.who, craft: a.craft });
    return;
  }
  if (a.inside >= 1) {
    if (!settled(craft) || (watch && watch.at < 1)) return;
    const out = p.order.toward ?? waiting(world, body.p) ?? homeOf(world, p) ?? body.p;
    a.side = sideFor(world, a.craft, p, body, out, craft.doors.cargo);
  }
  a.inside = clamp(a.inside - dt / climb, 0, 1);
  if (a.inside > 0) return;
  const step = stepOf(body, cabin, a.side);
  const ground = world.use(Ground);
  // Beside the edge of a bridge they climb down closer to it than usual.
  let at: Point = step;
  if (ground.floor(body.p.x, body.p.z, body.p.y))
    for (let k = 0.1; k < 0.5 && !ground.floor(at.x, at.z, body.p.y); k += 0.1)
      at = { x: lerp(step.x, body.p.x, k), z: lerp(step.z, body.p.z, k) };
  Object.assign(p, { x: at.x, z: at.z, x0: at.x, z0: at.z, heading: step.heading + Math.PI });
  p.y = ground.floor(at.x, at.z, body.p.y)?.y ?? null;
  halt(p);
  p.order = null;
  p.aboard = null;
  weigh(world, a.craft);
  world.emit('people:left', { who: p.who, craft: a.craft, place: placeAt(world, at.x, at.z) });
};

/** Puts one foot before the other. Off the end of a bridge onto the road, but not off its side: there they stay. */
const stepTo = (ground: GroundService, p: PersonData, x: number, z: number, look: boolean): boolean => {
  if (look) {
    const earth = ground.height(x, z);
    const y = ground.floor(x, z, p.y ?? earth)?.y ?? null;
    if (y === null && p.y !== null && p.y - earth > FALLS) return false;
    p.y = y;
  }
  p.x = x;
  p.z = z;
  return true;
};

/** Everybody turns quickly, and then less so. With something wide they do it steadily. */
const turnTo = (p: PersonData, to: number, rate: number, dt: number): void => {
  p.heading = p.wide
    ? p.heading + clamp(wrapAngle(to - p.heading), -WIDE * dt, WIDE * dt)
    : dampAngle(p.heading, to, rate, dt);
};

const walk = (world: World, dt: number): void => {
  const ground = world.use(Ground);
  for (const [, p] of world.query(Person)) {
    p.x0 = p.x;
    p.z0 = p.z;
    if (p.deck) {
      goAlong(world, p, p.deck);
      continue;
    }
    if (p.aboard) {
      ride(world, p, p.aboard, dt);
      continue;
    }
    const next = p.way[0];
    if (!next) {
      if (p.face !== null) turnTo(p, p.face, 3, dt);
      continue;
    }
    const far = between(p, next);
    const h = toward(p, next);
    const slows = p.wide ? Math.max(0.1, Math.cos(wrapAngle(h - p.heading))) : 1;
    const step = p.pace * slows * dt;
    const look = p.y !== null || world.tick % 12 === 0;
    if (far > step) {
      if (stepTo(ground, p, p.x + Math.sin(h) * step, p.z - Math.cos(h) * step, look)) turnTo(p, h, 8, dt);
      else halt(p);
      continue;
    }
    if (!stepTo(ground, p, next.x, next.z, look)) {
      halt(p);
      continue;
    }
    p.way.shift();
    if (p.way.length === 0) world.emit('people:arrived', { who: p.who });
  }
};

/** A door stands open for whoever is about to use it, and for as long as somebody sits in it. */
const doors = (world: World): void => {
  const wanted = new Map<CraftData, -1 | 1>();
  const kept = new Set<CraftData>();
  const crafts: [Entity, CraftData, BodyData][] = [...world.query(Craft, Body)];
  for (const [, p] of world.query(Person)) {
    if (p.order?.to === 'board' && !p.aboard) goAboard(world, p, p.order.craft, p.order.watch === true);
    const e = p.aboard?.craft ?? (p.order?.to === 'board' ? p.order.craft : undefined);
    const c = crafts.find(([id]) => id === e);
    if (!c) continue;
    const [craft, body] = [c[1], c[2]];
    if (p.aboard?.watch) {
      const { out, at } = p.aboard.watch;
      if (p.aboard.inside < 1 || out || at > 0) kept.add(craft);
    } else if (p.aboard) {
      if (p.aboard.inside < 1) wanted.set(craft, p.aboard.side);
    } else if (settled(craft) && between(p, body.p) < 5) {
      if (p.order?.to === 'board' && p.order.watch) kept.add(craft);
      else wanted.set(craft, sideFor(world, c[0], p, body, p));
    }
  }
  for (const [, craft] of crafts) {
    craft.doors.people = wanted.get(craft) ?? 0;
    craft.doors.lookout = kept.has(craft) ? -1 : 0;
  }
};

/** Somebody on their way into a craft, or halfway through its door. */
const climbing = (world: World, craft: Entity): Point | undefined => {
  const body = world.get(craft, Body);
  const airframe = world.get(craft, Craft)?.airframe;
  const cabin = airframe === undefined ? undefined : world.define(AIRFRAMES, airframe).cabin;
  if (!body || !cabin) return undefined;
  for (const [, p] of world.query(Person)) {
    if (p.aboard?.craft === craft && p.aboard.inside < 1) return stepOf(body, cabin, p.aboard.side);
    if (p.order?.to === 'board' && p.order.craft === craft && !p.aboard && between(p, body.p) < 16)
      return p.way.at(-1) ?? p;
  }
  return undefined;
};

export default defineSim({
  id: 'people',
  requires: ['flight', 'places', 'ground', 'clock'],
  components: [Person],
  content: [SIGHTS.entry('people', climbing)],
  start: settle,
  resume: settle,
  systems: [
    { id: 'people.think', phase: 'decide', every: 0.25, run: think },
    { id: 'people.doors', phase: 'decide', every: 0.1, run: doors },
    { id: 'people.walk', phase: 'react', after: ['flight.readings'], run: walk },
  ],
  on: {
    'player:ready'({ craft }, world) {
      // Whoever was aboard when it went down has walked home by the time it is hammered straight.
      for (const [, p] of world.query(Person)) if (p.aboard?.craft === craft) sendHome(world, p);
    },
    'clock:passed'(_, world) {
      // Hours went by, and everybody has done what they do. Not where you would see them jump.
      const crafts = [...world.query(Craft, Body)].map(([, , { p }]) => p);
      for (const [, p] of world.query(Person))
        if (p.busy === null && !p.aboard && !crafts.some((c) => between(c, p) < HEARD)) sendHome(world, p);
    },
  },
});
