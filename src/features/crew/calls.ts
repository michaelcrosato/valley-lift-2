import { add3, rotate3, vec3, type Entity, type World } from '#kernel/index.ts';
import { AIRFRAMES, Craft, Hanging, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body, Physics, type BodyData } from '#features/physics/api.ts';
import { aimOf, closest, overhead, SKIDS, type Aim } from '#features/places/api.ts';
import { alongIn, Crew, type Call, type Eyes, type Way } from './api.ts';

/** The heights and distances that he says, metres. In between he rounds. */
export const NUMBERS = [20, 15, 10, 8, 6, 5, 4, 3, 2, 1] as const;
/** Seconds between two things he says. Numbers on the way down come faster than anything else. */
const PAUSE = 0.9;
const COUNTS = 0.55;
/** Seconds between two words about where it is, if they are not the same, and if they are. */
const STEERS = 1.5;
const REPEATS = 4.5;
/** Somebody who talks is half a second behind what they see, and he knows it. */
const AHEAD = 0.5;

/** What swings comes back by itself. Of how far it is out just now he only counts so much: you fly the hook, not the load. */
const SWINGS = 0.35;

/** Only so low and so slow does it matter how far it is off to one side. */
const LOW = 22;
const SLOW = 9;
/** Metres from the middle that are good enough: of a pad, for something on a line, and for one skid on a wall. */
const FITS = { pad: 2, load: 0.9, perch: 0.35 } as const;
/** So far from a landing, or so high over it, it is a new one. */
const ANEW = 12;
/** What hangs so low has as good as come down, metres, and nobody drags it anywhere. */
const TOUCHES = 0.3;

/** Room he wants to see between the blades and anything that stands there, and a wire, metres. */
const SPARE = { blades: 1.5, tail: 1.2, ground: 1, wire: 5 } as const;

/** You are right above it. */
const HOLD = 'crew.call.hold';

const at = vec3();
const arm = vec3();
const WAYS: readonly (readonly [Way, number, number])[] = [
  ['front', 0, -1],
  ['right', 1, 0],
  ['behind', 0, 1],
  ['left', -1, 0],
];

/** Something far off to one side, seen from the helicopter: how many metres to the right and ahead. */
const seenFrom = (heading: number, x: number, z: number): { right: number; ahead: number } => {
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  return { right: x * c + z * s, ahead: x * s - z * c };
};
const wayTo = (right: number, ahead: number): Way =>
  Math.abs(right) > Math.abs(ahead) ? (right > 0 ? 'right' : 'left') : ahead > 0 ? 'front' : 'behind';

/** What the blades or the tail are about to touch. A rotor is a disc, and he looks along its edge. */
const blades = (world: World, c: CraftData, b: BodyData): Call | undefined => {
  const { rotor, tail } = world.define(AIRFRAMES, c.airframe);
  const things = world.use(Physics);
  const ground = world.use(Ground);
  add3(at, rotate3(at, b.q, tail.at), b.p);
  if (things.discHits(at, b.q, SPARE.tail + 0.6, 1.6)) return { say: 'crew.call.tail' };
  add3(at, rotate3(at, b.q, rotor.hub), b.p);
  const hub = { ...at };
  const trees = ground.trees(hub.x, hub.z, rotor.radius + 4 + SPARE.blades).filter((t) => {
    const up = (hub.y - t.y) / t.height;
    const wood = t.crown * (1 - up) * 0.5 + t.trunk;
    return up > 0 && up < 1 && Math.hypot(t.x - hub.x, t.z - hub.z) < rotor.radius + wood + SPARE.blades;
  });
  if (trees[0]) {
    const { right, ahead } = seenFrom(c.read.heading, trees[0].x - hub.x, trees[0].z - hub.z);
    return { say: 'crew.call.blades', way: wayTo(right, ahead) };
  }
  // A hillside comes up to the blades before the skids are down.
  const rises = WAYS.find(([, x, z]) => {
    const edge = rotor.radius + 0.4;
    add3(at, rotate3(at, b.q, Object.assign(arm, { x: x * edge, y: 0, z: z * edge })), hub);
    return ground.height(at.x, at.z, at.y) > at.y - SPARE.ground;
  });
  if (rises) return { say: 'crew.call.blades', way: rises[0] };
  if (!things.discHits(hub, b.q, rotor.radius + SPARE.blades, 1)) return undefined;
  const out = rotor.radius * 0.55;
  const way = WAYS.find(([, x, z]) => {
    add3(at, rotate3(at, b.q, Object.assign(arm, { x: x * out, y: 0, z: z * out })), hub);
    return things.discHits(at, b.q, rotor.radius - out + SPARE.blades, 1) !== undefined;
  });
  return way && { say: 'crew.call.blades', way: way[0] };
};

const wires = (world: World, c: CraftData, b: BodyData): Call | undefined => {
  const reach = world.define(AIRFRAMES, c.airframe).rotor.radius + SPARE.wire;
  for (const s of overhead(world, b.p.x, b.p.z, reach)) {
    const w = closest(s, b.p.x, b.p.z);
    // What is well below the skids is no trouble, until you come down on it.
    if (w.y + 2 < b.p.y - SKIDS) continue;
    const { right, ahead } = seenFrom(c.read.heading, w.x - b.p.x, w.z - b.p.z);
    return { say: 'crew.call.wires', way: wayTo(right, ahead) };
  }
  return undefined;
};

/** Ground that falls away to one side, where a helicopter would roll off its skids. */
const slope = (world: World, b: BodyData): Call | undefined => {
  const ground = world.use(Ground);
  const high = (x: number, z: number): number => {
    add3(at, rotate3(at, b.q, Object.assign(arm, { x, y: 0, z })), b.p);
    return ground.top(at.x, at.z, b.p.y);
  };
  const right = high(-1.15, 0) - high(1.15, 0);
  const ahead = high(0, 1.6) - high(0, -1.6);
  return Math.max(Math.abs(right) / 2.3, Math.abs(ahead) / 3.2) > 0.17
    ? { say: 'crew.call.slope', way: wayTo(right / 2.3, ahead / 3.2) }
    : undefined;
};

/** How fast it may sink at a height before he says something, m/s. What he says takes time to hear and to follow. */
const sinks = (height: number): number => (height < 2.5 ? 1.6 : Math.max(2.3, 0.45 * height));

/** What cannot wait, and after how many seconds he says it again. */
const warns = (
  world: World,
  c: CraftData,
  b: BodyData,
  e: Entity,
  aim: Aim,
): readonly [seconds: number, call: Call] | undefined => {
  const { read } = c;
  const { height } = aim;
  const hangs = world.get(e, Hanging);
  if (read.landed) return undefined;
  if (height < 14 && read.climb < -sinks(height)) return [2.2, { say: 'crew.call.slower' }];
  if (read.height < 30) {
    const near = blades(world, c, b);
    if (near) return [3, near];
  }
  if (read.height < 60) {
    const wire = wires(world, c, b);
    if (wire) return [5, wire];
  }
  if (hangs && height > TOUCHES && height < 9 && Math.hypot(hangs.swing.x, hangs.swing.z) > 2)
    return [4, { say: 'crew.call.swings' }];
  if (!hangs && read.height < 4 && read.climb < 0.1 && read.speed > 3)
    return [2.2, { say: 'crew.call.slower' }];
  if (hangs || aim.goal || read.height > 7 || read.speed > 3 || read.climb > 0.6) return undefined;
  const falls = slope(world, b);
  return falls && [9, falls];
};

/** The next number on the way down. */
const counts = (eyes: Eyes, { height }: Aim, climb: number): Call | undefined => {
  if (height > eyes.height + 1.5) eyes.height = 99;
  if (climb > -0.12 || height < 0.3) return undefined;
  const n = NUMBERS.findLast((m) => height <= m + 0.12 - climb * 0.3);
  return n !== undefined && n < eyes.height ? { say: 'crew.call.height', n } : undefined;
};

/** How far it is off the mark, or that it is right above it. */
const steers = (
  world: World,
  eyes: Eyes,
  aim: Aim,
  c: CraftData,
  b: BodyData,
  e: Entity,
): Call | undefined => {
  const { goal, landing, down, far, height } = aim;
  const hangs = world.get(e, Hanging);
  if (height > ANEW || far > ANEW) eyes.comes = true;
  if (!goal || height > 2 * LOW) Object.assign(eyes, { drift: '', holds: false });
  if (!goal || !eyes.comes || height > LOW || c.read.speed > SLOW || c.read.climb > 0.7) return undefined;
  if (hangs && height < TOUCHES) return undefined;
  const still = (v: number | undefined): number => (v ?? 0) * SWINGS;
  const move = { x: b.v.x + still(hangs?.swing.x), z: b.v.z + still(hangs?.swing.z) };
  const { right, ahead } = seenFrom(
    c.read.heading,
    goal.x - down.x + (hangs?.off.x ?? 0) - still(hangs?.off.x) - move.x * AHEAD,
    goal.z - down.z + (hangs?.off.z ?? 0) - still(hangs?.off.z) - move.z * AHEAD,
  );
  const off = Math.max(Math.abs(right), Math.abs(ahead));
  const fits = landing?.perch ? FITS.perch : hangs ? FITS.load : Math.min(FITS.pad, goal.radius * 0.3);
  if (off > fits * 1.4) eyes.holds = false;
  if (off < fits || eyes.holds) {
    const band = landing?.hover;
    if (band && height > band[1]) return { say: 'crew.call.lower' };
    if (band && height < band[0]) return { say: 'crew.call.higher' };
    // He says it once, and only to somebody whom he has told something else before.
    if (eyes.holds || (eyes.drift === '' && !band) || Math.hypot(move.x, move.z) > 1.5) return undefined;
    return { say: HOLD };
  }
  const way = wayTo(right, ahead);
  if (off < 0.8) return { say: 'crew.call.bit', way };
  const n = NUMBERS.reduce((a, m) => (Math.abs(m - off) < Math.abs(a - off) ? m : a));
  return { say: 'crew.call.drift', way, n };
};

const same = ({ say, n, way }: Call): string => `${say} ${String(n ?? '')} ${way ?? ''}`;

const calls = (world: World, eyes: Eyes, call: Call, last: Eyes['last']): void => {
  eyes.at = world.time;
  eyes.last = last;
  world.emit('crew:call', call);
};

/** He has his head out of the door, and says what he sees. */
export const looksDown = (world: World, e: Entity): void => {
  const c = world.get(e, Craft);
  const b = world.get(e, Body);
  const p = alongIn(world, e);
  if (!c || !b || c.wrecked || !p || p.aboard!.watch!.at < 0.7) return;
  const { eyes } = world.state(Crew);
  if (c.read.landed) {
    Object.assign(eyes, { height: 0, drift: '', holds: false, comes: false });
    return;
  }
  const quiet = world.time - eyes.at;
  if (quiet < COUNTS) return;
  const aim = aimOf(world, e);
  const danger = warns(world, c, b, e, aim);
  if (danger) {
    const [again, call] = danger;
    if (world.time - (eyes.warned[call.say] ?? -Infinity) > again) {
      eyes.warned[call.say] = world.time;
      calls(world, eyes, call, 'other');
      return;
    }
  }
  const number = counts(eyes, aim, c.read.climb);
  const turn = steers(world, eyes, aim, c, b, e);
  const told = world.time - eyes.since;
  const steer = turn && told > (same(turn) === eyes.drift ? REPEATS : STEERS) ? turn : undefined;
  // A number and then a word, if there are both. Close to the ground only the numbers matter, as long as it fits.
  const first =
    steer && (number === undefined || (eyes.last === 'height' && !(aim.height < 4 && eyes.holds)));
  if (first) {
    if (quiet < PAUSE) return;
    eyes.since = world.time;
    eyes.drift = same(steer);
    if (steer.say === HOLD) eyes.holds = true;
    calls(world, eyes, steer, 'drift');
  } else if (number) {
    eyes.height = number.n!;
    calls(world, eyes, number, 'height');
  }
};

/** Something has happened that he says at once. */
export const calledOut = (world: World, e: Entity, say: string): void => {
  const p = alongIn(world, e);
  if (!p || p.aboard!.watch!.at < 0.7) return;
  calls(world, world.state(Crew).eyes, { say }, 'other');
};
