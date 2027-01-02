/** What the dog at the camp makes of the world, and what it does about it. */
import { approach, clamp, clamp01, lerp, smoothstep, wrapAngle, type World } from '#kernel/index.ts';
import { hourOf, isDark } from '#features/clock/api.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson, gapTo, hullOf, nearSide, pathOn, stepOf, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, playerAt, standAt, underRoof } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { strideOf } from './gait.ts';
import { Dog, STEP, type DogData, type Holds } from './api.ts';

/** Metres a second. */
const WALKS = 1.05;
const TROTS = 2.4;
const RUNS = 6.4;
/** Seconds of quiet it takes until it stays. */
const TAKES = 78;
/** What one fright costs. */
const COSTS = 0.13;

/** Spots in the pad's own axes. It has lived behind the broken tail, and comes from there a little further each time. */
const LAIR = { x: 25.1, z: -16.7, turn: -60 };
const STEPS = [
  { x: 21, z: -17.4, turn: -100, holds: 'stands' },
  { x: 16.8, z: -14.7, turn: -110, holds: 'sits' },
  { x: 10.3, z: -14, turn: -140, holds: 'lies' },
  { x: 6.6, z: -10.6, turn: -150, holds: 'sits' },
] as const satisfies readonly (Point & { turn: number; holds: Holds })[];
/** Under the awning, where the noise is less and no rain falls. */
const AWNING = { x: -13, z: -5.6, turn: 70 };
const FIRE = { x: -12.2, z: 12.3, turn: 200 };
/** From where one sees who is coming. */
const LOOKOUT = { x: -7.6, z: -15.4, turn: 10 };
/** What it does all day when nothing happens. */
const PASTIMES: readonly (Point & { turn: number; holds: Holds; seconds: number })[] = [
  { ...FIRE, holds: 'dozes', seconds: 70 },
  { x: -10.4, z: -6.1, turn: 60, holds: 'lies', seconds: 55 },
  { x: 15.7, z: 1.9, turn: 150, holds: 'sniffs', seconds: 9 },
  { x: 12.3, z: -9.8, turn: 160, holds: 'sniffs', seconds: 7 },
  { x: 11.9, z: 8, turn: 150, holds: 'sniffs', seconds: 8 },
  { x: 7.6, z: 15.6, turn: 190, holds: 'sits', seconds: 28 },
  { x: -8.9, z: 3.4, turn: 90, holds: 'lies', seconds: 60 },
  { x: -9.4, z: -3.2, turn: 80, holds: 'scratches', seconds: 5 },
  { x: 21.6, z: -13.4, turn: 45, holds: 'sniffs', seconds: 10 },
];

/** Something it wants. With another name than before, it drops what it was doing. */
interface Aim extends Point {
  readonly goal: string;
  readonly heading?: number;
  readonly holds: Holds;
  readonly pace: number;
  readonly look?: DogData['look'];
  readonly wags?: number;
  readonly pants?: number;
}

const at = (world: World, s: Point & { readonly turn: number }): Point & { heading: number } =>
  standAt(world.define(PLACES, HOME), s);

/** How bad the rotors are over there, 0 to about 1. */
const din = (world: World, p: Point, far: number): number => {
  let most = 0;
  for (const [, c, b] of world.query(Craft, Body)) {
    if (c.wrecked) continue;
    const away = Math.hypot(b.p.x - p.x, b.p.z - p.z, Math.max(0, c.read.height));
    most = Math.max(most, c.read.rotor * smoothstep(far, far * 0.4, away));
  }
  return most;
};

/** You sit at home with everything off. */
const still = (world: World): boolean => {
  const you = playerAt(world);
  return you?.place === HOME && !you.craft.wrecked && you.craft.read.landed && you.craft.read.rotor < 0.06;
};

/** Beside the door you would get out by, if anybody ever did, on the side it comes from. */
const door = (world: World, from: Point): (Point & { heading: number }) | undefined => {
  const you = playerAt(world);
  if (!you) return undefined;
  const { cabin } = world.define(AIRFRAMES, you.craft.airframe);
  if (!cabin) return undefined;
  const body = world.need(you.entity, Body);
  const step = stepOf(body, cabin, nearSide(body, from));
  // Far enough from it to see over the sill.
  return {
    x: step.x - Math.sin(step.heading) * 1.1,
    z: step.z + Math.cos(step.heading) * 1.1,
    heading: step.heading,
  };
};
const you = (world: World): DogData['look'] => {
  const p = playerAt(world);
  return p ? { x: p.x, z: p.z, up: 1.75 } : null;
};

/** It is not sure about you yet. */
const shy = (world: World, d: DogData): Aim => {
  const lair = at(world, LAIR);
  if (din(world, d, 110) > 0.05 || !still(world) || isDark(world))
    return { goal: 'lair', ...lair, holds: 'lies', pace: d.came > 0 ? RUNS : TROTS };
  const n = Math.min(STEPS.length, Math.floor(d.trust * (STEPS.length + 1)));
  const to = door(world, d);
  const s = STEPS[n];
  let spot: Aim | undefined;
  if (s) {
    spot = { goal: `step ${String(n)}`, ...at(world, s), holds: s.holds, pace: lerp(WALKS, 1.5, n / 4) };
    // You have put the helicopter down right there.
    for (const [, c, b] of world.query(Craft, Body))
      if (hullOf(world, c, b).some((w) => gapTo(w, spot!) < 1.6)) spot = undefined;
  }
  if (!spot && to) spot = { goal: 'door', ...to, holds: 'sits', pace: WALKS };
  const look = you(world);
  return { ...(spot ?? { goal: 'lair', ...lair, holds: 'lies' as const, pace: TROTS }), look };
};

/** Somebody comes in who is not here yet. */
const comes = (world: World): (Point & { readonly up: number }) | undefined => {
  const camp = world.define(PLACES, HOME);
  for (const [, c, b] of world.query(Craft, Body)) {
    if (c.wrecked || c.read.landed) continue;
    const [x, z] = [camp.x - b.p.x, camp.z - b.p.z];
    const away = Math.hypot(x, z);
    if (away < 70 || away > 520 || c.read.height > 260) continue;
    // Towards the camp, and not past it.
    if (x * b.v.x + z * b.v.z > away * 3) return { x: b.p.x, z: b.p.z, up: c.read.height };
  }
  return undefined;
};

/** It lives here. */
const settled = (world: World, d: DogData): Aim => {
  const rng = world.rng('dog');
  const tent = at(world, AWNING);
  const loud = din(world, d, 60);
  if (loud > 0.1 || (d.goal === 'hides' && din(world, d, 90) > 0.05))
    return { goal: 'hides', ...tent, holds: 'sits', pace: RUNS, look: you(world) };
  const far = comes(world);
  if (far) {
    if (d.goal !== 'watch') {
      d.barks = 3 + Math.floor(rng.next() * 3);
      d.next = world.time + 1.2;
    }
    return { goal: 'watch', ...at(world, LOOKOUT), holds: 'stands', pace: RUNS, look: far, wags: 0.35 };
  }
  const flies = playerAt(world)?.craft.read.landed === false;
  if (flies) d.greeted = false;
  const to = door(world, d);
  if (!d.greeted && to && still(world)) {
    if (d.goal !== 'greets') d.until = world.time + 34;
    if (world.time < d.until)
      return {
        ...{ goal: 'greets', ...to, holds: 'sits', pace: 4.6 },
        ...{ look: you(world), wags: 1, pants: smoothstep(26, 8, d.until - world.time) },
      };
    d.greeted = true;
  }
  if (rainAt(world, d.x, d.z) > 0.06) return { goal: 'dry', ...tent, holds: 'lies', pace: TROTS };
  const h = hourOf(world);
  if (h > 20.6 || h < 5.6) return { goal: 'sleeps', ...at(world, FIRE), holds: 'curls', pace: WALKS };

  const now = d.goal.startsWith('idles ') ? PASTIMES[Number(d.goal.slice(6))] : undefined;
  let i = now ? PASTIMES.indexOf(now) : -1;
  // The time only runs once it is there.
  if (now && d.path.length > 0) d.until = world.time + now.seconds;
  if (!now || world.time >= d.until) {
    const free = PASTIMES.flatMap((p, k) => {
      const spot = at(world, p);
      const taken = [...world.query(Craft, Body)].some(([, c, b]) =>
        hullOf(world, c, b).some((w) => gapTo(w, spot) < 1),
      );
      return k === i || taken ? [] : [k];
    });
    i = free[Math.floor(rng.next() * free.length)] ?? 0;
    d.until = world.time + 30;
  }
  const p = PASTIMES[i]!;
  // Whoever is about is worth a look. Sheep would be more so.
  const dagny = findPerson(world, 'dagny');
  const looks = dagny && Math.hypot(dagny.x - d.x, dagny.z - d.z) < 9 && p.holds === 'lies';
  return {
    ...{ goal: `idles ${String(i)}`, ...at(world, p), holds: p.holds, pace: i % 3 === 0 ? WALKS : 1.3 },
    ...(looks && { look: { x: dagny.x, z: dagny.z, up: 1.6 } }),
    wags: looks && Math.floor(world.time / 6) % 4 === 0 ? 0.5 : 0,
  };
};

/** Takes it one step along its way. */
const move = (d: DogData): void => {
  const dt = STEP;
  let to = d.path[0];
  while (to && Math.hypot(to.x - d.x, to.z - d.z) < (d.path.length > 1 ? 0.45 : 0.14)) {
    d.path.shift();
    to = d.path[0];
  }
  if (!to) {
    d.speed = approach(d.speed, 0, 9 * dt);
    if (d.face !== null) {
      const turn = wrapAngle(d.face - d.heading);
      d.heading = wrapAngle(d.heading + clamp(turn, -2.6 * dt, 2.6 * dt));
    }
    return;
  }
  const [dx, dz] = [to.x - d.x, to.z - d.z];
  const left = Math.hypot(dx, dz);
  const turn = wrapAngle(Math.atan2(dx, -dz) - d.heading);
  const quick = lerp(3.4, 6, smoothstep(1, 5, d.speed));
  d.heading = wrapAngle(d.heading + clamp(turn, -quick * dt, quick * dt));
  // It turns first and goes then, and slows down before it stops.
  const ahead = Math.max(0.08, Math.cos(Math.min(Math.PI / 2, Math.abs(turn))));
  const stops = d.path.length === 1 ? Math.sqrt(2 * 5 * left) : Infinity;
  d.speed = approach(d.speed, Math.min(d.pace * ahead, stops), (d.speed > d.pace ? 9 : 6.5) * dt);
  const gone = Math.min(d.speed * dt, left);
  // Along where it looks, but never round and round a spot it cannot turn to.
  const near = smoothstep(1.2, 0.3, left);
  const [hx, hz] = [lerp(Math.sin(d.heading), dx / left, near), lerp(-Math.cos(d.heading), dz / left, near)];
  d.x += hx * gone;
  d.z += hz * gone;
  d.way = (d.way + gone / strideOf(d.speed)) % 64;
};

/** Puts it somewhere at once. */
const put = (world: World, d: DogData, s: Point & { readonly turn: number }): void => {
  const { x, z, heading } = at(world, s);
  Object.assign(d, { x, z, heading, px: x, pz: z, was: heading, speed: 0, path: [], goal: '' });
};

export const live = (world: World): void => {
  const d = world.state(Dog);
  d.at = world.time;
  if (d.stage === 'hidden') return;
  [d.px, d.pz, d.was] = [d.x, d.z, d.heading];
  if (d.stage === 'shy' && still(world) && !isDark(world)) {
    // A bird, a hand on the lever: it waits a little until it believes that it is quiet.
    if (din(world, d, 110) < 0.05 && playerAt(world)!.craft.read.landedFor > 5)
      d.trust = clamp01(d.trust + STEP / TAKES);
  }

  const aim = d.stage === 'shy' ? shy(world, d) : settled(world, d);
  if (aim.goal !== d.goal) {
    const n = d.stage === 'shy' ? STEPS.findIndex((_, i) => aim.goal === `step ${String(i)}`) + 1 : 0;
    if (d.stage === 'shy' && aim.goal === 'lair' && d.came > 0 && din(world, d, 110) > 0.05) {
      d.trust = Math.max(0, d.trust - COSTS);
      world.emit('dog:fled', { step: d.came });
      d.came = 0;
    }
    if (n > d.came || (aim.goal === 'door' && d.came < STEPS.length + 1)) d.came = n || STEPS.length + 1;
    d.goal = aim.goal;
    d.path = pathOn(world, d, aim);
  }
  // The door goes where the helicopter goes, and that is not always where it was.
  const end = d.path.at(-1);
  if (end && Math.hypot(end.x - aim.x, end.z - aim.z) > 0.5) d.path = pathOn(world, d, aim);
  const going = d.path.length > 0;
  d.pace = aim.pace;
  d.face =
    aim.look && aim.goal !== 'door' && aim.goal !== 'greets'
      ? Math.atan2(aim.look.x - d.x, d.z - aim.look.z)
      : (aim.heading ?? null);
  d.look = aim.look ?? null;
  move(d);
  if (going && d.path.length === 0 && d.stage === 'shy') {
    if (d.goal === 'step 0') world.emit('dog:seen', {});
    else if (d.goal === 'step 2') world.emit('dog:nearer', { step: 3 });
  }
  if (going && d.path.length === 0 && d.goal === 'greets') world.emit('dog:greets', {});

  // Rain gets into its coat, and out again all at once, over whoever stands next to it.
  const rain = underRoof(world, d.x, d.z) ? 0 : rainAt(world, d.x, d.z);
  d.wet = clamp01(d.wet + rain * STEP * 0.08 - (rain > 0 ? 0 : STEP / 400));
  const arrived = d.path.length === 0 && d.speed < 0.05;
  if (d.holds === 'shakes') {
    d.wet = Math.max(0, d.wet - STEP * 0.45);
    if (d.wet === 0) d.holds = aim.holds;
  } else if (arrived && d.wet > 0.35 && rain === 0) {
    d.holds = 'shakes';
    d.wet = 0.8;
    world.emit('dog:shakes', { x: d.x, z: d.z });
  } else d.holds = arrived ? aim.holds : 'stands';

  if (d.barks > 0 && world.time >= d.next) {
    // Not with its nose on the ground, and not out of its sleep.
    d.barks--;
    d.barked = world.time;
    d.next = world.time + 0.32 + 0.9 * world.rng('dog').next() ** 2;
    world.emit('dog:barks', { x: d.x, z: d.z });
  }
  const ran = d.speed > 4 ? 1 : 0;
  d.pants = approach(d.pants, Math.max(aim.pants ?? 0, ran), (ran ? 0.12 : 0.05) * STEP);
  d.wags = approach(d.wags, aim.wags ?? 0, 1.6 * STEP);

  if (d.stage === 'shy' && d.trust >= 1 && d.goal === 'door' && arrived) {
    d.stage = 'home';
    // It stays where it is for now, and has something to wag about.
    d.greeted = false;
    d.goal = 'greets';
    d.until = world.time + 45;
    world.emit('dog:stays', {});
  }
};

/** It comes to live behind the tail, as far as anybody can tell. */
export const appear = (world: World): void => {
  const d = world.state(Dog);
  if (d.stage !== 'hidden') return;
  d.stage = 'shy';
  put(world, d, LAIR);
};

/** Hours have gone by at once. */
export const later = (world: World, hours: number): void => {
  const d = world.state(Dog);
  if (d.stage === 'hidden') return;
  if (d.stage === 'shy') {
    // It has looked at you all that time.
    d.trust = Math.min(0.92, d.trust + 0.05 * hours);
    d.came = 0;
    put(world, d, LAIR);
  } else {
    d.greeted = true;
    put(world, d, rainAt(world, d.x, d.z) > 0.06 ? AWNING : FIRE);
  }
  d.wet = 0;
  d.pants = 0;
  d.barks = 0;
};

/** It has something to say as well. */
export const answer = (world: World, times: number, after: number): void => {
  const d = world.state(Dog);
  d.barks = times;
  d.next = world.time + after;
};
