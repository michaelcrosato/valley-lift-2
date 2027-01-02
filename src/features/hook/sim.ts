import {
  add3,
  addScaled3,
  clamp01,
  cross3,
  defineSim,
  dot3,
  len3,
  lerp,
  noise1,
  rotate3,
  set3,
  smoothstep,
  sub3,
  TICK,
  unrotate3,
  vec3,
  type Entity,
  type World,
} from '#kernel/index.ts';
import { Craft, Hanging, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body, centreOf, push, speedAt, turn, type BodyData } from '#features/physics/api.ts';
import { airDensity, windAt } from '#features/weather/api.ts';
import {
  Afloat,
  dropRing,
  eyeOf,
  free,
  hookOf,
  hurtLoad,
  loadOf,
  LOADS,
  Slung,
  type Load,
  type Sail,
  type SlungData,
} from './api.ts';
import { float } from './hull.ts';

/**
 * The line is a stiff spring that only pulls. So stiff for every kilogram on it, N/m, and so much of its bounce is lost.
 * That gives it a hand's breadth under any load, and the same bounce.
 */
const STIFF = 130;
const DAMPS = 0.35;
/** What it carries before it breaks, N: more than two tons. */
const STRONG = 24000;
/** How soon a load that turns on its swivel comes to rest, 1/s, and how hard the air turns it, rad/s2. */
const CALMS = 0.9;
const TURNS = 0.16;
/** Water holds on to it so many times as hard as air. */
const WATER = 160;
/** Branches hold on to it, N for each m/s. */
const BRANCHES = 520;
/** It stands when it is so close to the ground, m, and so slow, m/s. */
const STANDS = { low: 0.08, speed: 0.3 } as const;
/** Seconds until it counts as lifted, and as standing. */
const LIFTED = 0.3;
const SET = 0.4;
/** It takes a knock of so many m/s without harm. What each m/s above that costs. */
const TOUGH = 2.2;
const HARM = 0.13;
/** Whatever falls rocks from one edge onto the other afterwards. So many seconds of that are one fall, and its worst knock counts. */
const FALL = 1.5;

/** How a board takes the air that comes along it and square to it. */
const SAIL = {
  along: 1.9,
  square: 1.2,
  /** How far the middle of its push wanders, for each metre it is wide, and how fast it goes to and fro and across, radians a second. */
  sways: 0.22,
  beats: [13.3, 9.1],
} as const;

const up = vec3();
const fore = vec3();
const side = vec3();
const hook = vec3();
const eye = vec3();
const line = vec3();
const u = vec3();
const v = vec3();
const f = vec3();
const at = vec3();
const wind = vec3();

/** Metres of clear air under its lowest foot, above the ground or above water. */
const lowOf = (l: Load, b: BodyData, floor: (x: number, z: number) => number): number => {
  let low = Infinity;
  for (const foot of l.feet) {
    rotate3(at, b.q, foot);
    low = Math.min(low, at.y + b.p.y - floor(at.x + b.p.x, at.z + b.p.z));
  }
  return low;
};

/** What air does to a board that meets it at this slant, 0 along it and 1 square to it, for each unit of its pressure. */
const slants = (sine: number): number => sine * lerp(SAIL.along, SAIL.square, sine);
/**
 * Air that meets a board at a slant pushes on it near the edge that comes first, and tips that further the way it is
 * already tipped. While that is slow the weight below the line puts it right again. From some speed on it does not.
 */
const sail = (world: World, { high, wide, area }: Sail, b: BodyData): void => {
  rotate3(up, b.q, set3(up, 0, 1, 0));
  set3(at, b.p.x + up.x * high, b.p.y + up.y * high, b.p.z + up.z * high);
  windAt(wind, world, at);
  sub3(u, speedAt(u, b, at), wind);
  const across = dot3(u, up);
  const along = Math.sqrt(Math.max(0, dot3(u, u) - across * across));
  const all = Math.hypot(along, across);
  // The edge that comes first is where it is going, not counting what goes through it.
  const ahead = (wide / 4) * (along / (all + 0.5));
  const far = along > 0.1 ? 1 / along : 0;
  set3(fore, (u.x - up.x * across) * far, (u.y - up.y * across) * far, (u.z - up.z * across) * far);
  cross3(side, up, fore);
  // Behind a board that stands across the wind the air lets go of one edge and then of another.
  const loose =
    (SAIL.sways * wide * smoothstep(0.2, 0.55, Math.abs(across) / Math.max(0.1, all))) /
    Math.max(1, all / 26);
  addScaled3(at, at, fore, ahead + loose * Math.sin(world.time * SAIL.beats[0]));
  addScaled3(at, at, side, loose * Math.sin(world.time * SAIL.beats[1]));
  // There it moves differently while the board turns, and that is what calms it down.
  sub3(u, speedAt(u, b, at), wind);
  const fast = len3(u);
  const through = dot3(u, up);
  if (fast < 0.1) return;
  const k =
    -0.5 * airDensity(at.y) * area * fast * fast * slants(Math.abs(through) / fast) * Math.sign(through);
  push(b, set3(f, up.x * k, up.y * k, up.z * k), at);
};

/** Air, water and branches on a load that is not standing. */
const resist = (world: World, e: Entity, l: Load, s: SlungData, b: BodyData): void => {
  const ground = world.use(Ground);
  centreOf(at, b);
  windAt(wind, world, at);
  sub3(u, b.v, wind);
  const k = -0.5 * airDensity(at.y) * l.drag * len3(u);
  set3(f, u.x * k, u.y * k, u.z * k);
  const level = ground.water(at.x, at.z);
  const deep = level === undefined ? 0 : clamp01((level - at.y) / 0.8 + 0.5);
  let held = 0;
  if (deep > 0) held = 0.6 * WATER * l.drag * len3(b.v) * deep;
  if (s.low < 30)
    for (const t of ground.trees(at.x, at.z, 3.5)) {
      const up = (at.y - t.y) / t.height;
      const wide = t.crown * clamp01((1 - up) / 0.8);
      if (up > 0.18 && Math.hypot(t.x - at.x, t.z - at.z) < wide) held += BRANCHES;
    }
  set3(f, f.x - b.v.x * held, f.y - b.v.y * held, f.z - b.v.z * held);
  push(b, f, at);
  if (l.sail) sail(world, l.sail, b);
  // It hangs on a swivel. The air turns it a little, now this way and now that, and stops it again.
  unrotate3(u, b.q, b.w);
  const { x, y, z } = b.inertia;
  const calm = -CALMS * (1 + held / BRANCHES);
  set3(u, u.x * x * calm, u.y * y * calm, u.z * z * calm);
  turn(b, rotate3(u, b.q, u));
  if (s.up) turn(b, set3(u, 0, TURNS * y * noise1(world.time * 0.09 + e * 7.3, 51), 0));
};

/** What the line does to the two that hang on it. */
const pull = (world: World, e: Entity, l: Load, s: SlungData, b: BodyData): void => {
  const craft = s.craft!;
  const c = world.get(craft, Craft);
  const cb = world.get(craft, Body);
  if (!c || !cb || c.wrecked || !hookOf(hook, world, craft, cb)) {
    free(world, e, 'wreck');
    return;
  }
  sub3(line, hook, eyeOf(eye, l, b));
  const long = len3(line) || 1;
  const slack = l.line - long;
  const was = world.get(craft, Hanging);
  speedAt(u, cb, hook);
  speedAt(v, b, eye);
  const swing = vec3(v.x - u.x, v.y - u.y, v.z - u.z);
  const apart = -(swing.x * line.x + swing.y * line.y + swing.z * line.z) / long;
  let force = 0;
  if (slack < 0) {
    const k = (l.stiff ?? STIFF) * b.mass;
    const stretch = -slack;
    // A line has no slack to give at first, so its damping comes in with the first centimetres.
    force = k * stretch + 2 * DAMPS * Math.sqrt(k * b.mass) * apart * Math.min(1, stretch / 0.04);
    force = Math.max(0, force);
    if (was && was.slack > 0) world.emit('hook:taut', { craft, load: e, speed: Math.max(0, apart) });
    if (force > STRONG && !l.alive) {
      free(world, e, 'snapped');
      return;
    }
    set3(f, (line.x / long) * force, (line.y / long) * force, (line.z / long) * force);
    push(b, f, eye);
    set3(f, -f.x, -f.y, -f.z);
    push(cb, f, hook);
  } else set3(f, 0, 0, 0);
  s.pull = force;
  const off = vec3(-line.x, -line.y, -line.z);
  world.add(craft, Hanging, { pull: { ...f }, off, swing, low: s.low, slack: Math.max(0, slack) });
};

/** What floats, or lies somewhere with water around it, is not in the air. */
const floats = (l: Load, s: SlungData): boolean => l.hull !== undefined && s.low <= 0;

const hang = (world: World): void => {
  for (const [e, s, b] of world.query(Slung, Body)) {
    const l = world.define(LOADS, s.kind);
    if (l.hull) float(world, e, l.hull, b);
    if (!floats(l, s) && (s.up || s.pull > 0 || s.low > STANDS.low)) resist(world, e, l, s, b);
    if (s.craft !== null) pull(world, e, l, s, b);
  }
};

/** Whether it stands or hangs, and what of that is new. */
const look = (world: World): void => {
  const ground = world.use(Ground);
  for (const [e, s, b] of world.query(Slung, Body)) {
    const l = world.define(LOADS, s.kind);
    s.low = Math.max(
      0,
      lowOf(l, b, (x, z) => ground.top(x, z, b.p.y)),
    );
    const down = lowOf(l, b, (x, z) => ground.height(x, z, b.p.y)) < STANDS.low;
    s.aloft = down || floats(l, s) ? 0 : s.aloft + TICK;
    s.stood = down && len3(b.v) < STANDS.speed ? s.stood + TICK : 0;
    if (s.craft === null && !s.held) {
      // The line of whatever falls comes down beside it, and the line of a boat stays in the boat.
      if (l.hull) add3(s.ring, rotate3(s.ring, b.q, set3(s.ring, 0, l.hull.deck, l.eye.z + 1.3)), b.p);
      else if (s.aloft > 0 && world.tick % 12 === 0) dropRing(world, e, b.p);
    }
    if (!s.up && s.aloft > LIFTED) {
      s.up = true;
      if (s.craft !== null) world.emit('hook:lifted', { craft: s.craft, load: e });
    }
    if (s.up && s.stood > SET) {
      s.up = false;
      world.emit('hook:set', { load: e, x: b.p.x, y: b.p.y, z: b.p.z });
    }
  }
};

/** When each load last struck something, and how hard, to say it only once. And the worst of this fall, and since when it falls. */
interface Blow {
  at: number;
  speed: number;
  worst: number;
  since: number;
}
const blows = new WeakMap<World, Map<Entity, Blow>>();

export default defineSim({
  id: 'hook',
  requires: ['physics', 'flight', 'ground', 'weather'],
  components: [Slung, Afloat],
  systems: [
    { id: 'hook.hang', phase: 'push', run: hang },
    { id: 'hook.look', phase: 'react', run: look },
  ],
  commands: {
    'hook:free'(_, world) {
      const p = playerCraft(world);
      const load = p && loadOf(world, p.entity);
      if (!load) return;
      const why = world.define(LOADS, load.slung.kind).keeps?.(world, load.entity);
      if (why === undefined) free(world, load.entity, 'hand');
      else world.emit('hook:kept', { craft: p.entity, load: load.entity, why });
    },
  },
  on: {
    'flight:crash'({ craft }, world) {
      const load = loadOf(world, craft);
      if (load) free(world, load.entity, 'wreck');
    },
    'physics:hit'({ entity, against, speed }, world) {
      const slung = world.get(entity, Slung);
      if (!slung) return;
      let mine = blows.get(world);
      if (!mine) blows.set(world, (mine = new Map<Entity, Blow>()));
      const last = mine.get(entity);
      if (last && world.time - last.at < 0.25 && speed < last.speed * 1.4) return;
      const falls = last && world.time - last.since < FALL ? last : undefined;
      const before = Math.max(TOUGH, falls?.worst ?? 0);
      mine.set(entity, {
        at: world.time,
        speed,
        worst: Math.max(speed, falls?.worst ?? 0),
        since: falls?.since ?? world.time,
      });
      world.emit('hook:struck', { load: entity, against, speed });
      if (!world.define(LOADS, slung.kind).alive) hurtLoad(world, entity, (speed - before) * HARM);
    },
  },
});
