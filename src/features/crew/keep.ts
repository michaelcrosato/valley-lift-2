import type { World } from '#kernel/index.ts';
import { LIVES } from '#features/casper/api.ts';
import { AIRFRAMES, Craft, Hanging, totalMass, type CraftData } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { outWithPole } from '#features/lamps/api.ts';
import { HOME } from '#features/outfit/api.ts';
import {
  asleep,
  boardToWatch,
  engage,
  findPerson,
  leave,
  letGo,
  rouse,
  type Lodging,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { Crew, HE, type CrewData } from './api.ts';

export const BY = 'crew';

/** Where he waits while you have both feet on the ground: by the fire at the camp, or with his mother. Nowhere else. */
const WAITS: Readonly<Record<string, Lodging>> = {
  [HOME]: { place: HOME, home: 'fire', dry: 'tent' },
  [LIVES.place]: LIVES,
};

/** As far as he comes running for it, metres. */
const NEAR = 62;
/** Seconds for which he leaves the helicopter alone after somebody else has asked for him. */
const LATER = 30;
/** Seconds after you said yes in which he comes at once, one time. Later he waits until he hears the engine. */
const EAGER = 40;
/** Seconds the engine has been off before he believes that you stay. */
const STAYS = 3;
/** And seconds he sits in there beside a cold engine, if nobody starts it. */
const SITS = 90;
/** Seconds he thinks about a load that is too heavy. */
const HEAVY = 240;

/** He puts his legs out below this height and this speed, and pulls them in above those. */
const OUT = { height: 45, speed: 14, laden: 22 } as const;
const IN = { height: 60, speed: 25 } as const;

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const wantsHim = (world: World, p: PersonData): boolean =>
  p.asked !== undefined && world.time - p.asked < LATER;
/** Kilos there are left for him. */
const room = (world: World, c: CraftData): number => {
  const a = world.define(AIRFRAMES, c.airframe);
  return a.grossMax - totalMass(a, c);
};
const turns = (c: CraftData): boolean => c.engine === 'starting' || c.engine === 'running';

/** In there: when he sits in the door, and when he gets out. */
const rides = (world: World, s: CrewData, p: PersonData): void => {
  const { craft, watch } = p.aboard!;
  const c = world.get(craft, Craft);
  const b = world.get(craft, Body);
  if (!c || !b || !watch) return;
  const { landed, height, speed } = c.read;
  const slow = world.has(craft, Hanging) ? OUT.laden : OUT.speed;
  if (landed || (height < OUT.height && speed < slow)) watch.out = true;
  else if (height > IN.height || speed > IN.speed) watch.out = false;

  const at = playerAt(world);
  const place = at?.entity === craft ? at.place : undefined;
  if (place === undefined || !(place in WAITS) || !landed || p.order) return;
  // Whoever has switched it off since he got in has no use for him now, and whoever never starts it has none either.
  const rests =
    !turns(c) && c.since > STAYS && (world.time - c.since > s.moved || world.time - s.moved > SITS);
  const full = c.read.landedFor > 3 && room(world, c) < 0;
  if (full && !rests) world.emit('crew:heavy', { craft });
  if (full) s.heavy = world.time;
  if (rests || full || s.stays || wantsHim(world, p)) leave(p);
};

/** Out there: whether he comes. */
const waits = (world: World, s: CrewData, p: PersonData): void => {
  const at = playerAt(world);
  const mine = p.busy === BY;
  const here = at !== undefined && !at.craft.wrecked && far(p, at) < NEAR;
  if (mine && here && !at.craft.read.landed) {
    // It is no use running after a helicopter.
    letGo(world, HE, BY);
    world.emit('crew:left', { craft: at.entity });
    return;
  }
  const eager = s.moved <= s.since && world.time - s.since < EAGER;
  const wanted =
    here &&
    at.craft.read.landed &&
    at.place !== undefined &&
    at.place in WAITS &&
    !s.stays &&
    (turns(at.craft) || eager) &&
    !wantsHim(world, p) &&
    (s.heavy === null || world.time - s.heavy > HEAVY);
  if (!wanted) {
    if (mine) letGo(world, HE, BY);
    return;
  }
  // His street comes first.
  if (outWithPole(world) === HE) {
    world.emit('crew:round', { craft: at.entity });
    return;
  }
  if (room(world, at.craft) < p.mass) {
    s.heavy = world.time;
    world.emit('crew:heavy', { craft: at.entity });
    if (mine) letGo(world, HE, BY);
    return;
  }
  const he = engage(world, HE, BY);
  if (!he) return;
  if (asleep(world, HE)) rouse(world, HE, 60);
  he.spare = true;
  if (!he.order) boardToWatch(he, at.entity);
};

/** Casper comes along when he hears the engine, and gets out again when it stops. */
export const keeps = (world: World): void => {
  const s = world.state(Crew);
  const p = findPerson(world, HE);
  if (!p || !s.hired || (p.busy !== null && p.busy !== BY)) return;
  if (p.aboard?.watch) rides(world, s, p);
  else if (!p.aboard) waits(world, s, p);
  const { active } = world.state(Jobs);
  const craft = p.aboard?.watch && world.get(p.aboard.craft, Craft);
  if (active && craft && !craft.read.landed) s.job = active.id;
};

/** He has got out, and this is where he stays now. */
export const gotOut = (world: World, place: string | undefined): void => {
  const p = findPerson(world, HE);
  const lives = place === undefined ? undefined : WAITS[place];
  if (p && lives) p.lives = lives;
  world.state(Crew).moved = world.time;
  letGo(world, HE, BY);
};
/** Nobody is hurt. The others drive him back to the camp along with what is left of it. */
export const fetched = (world: World): void => {
  const p = findPerson(world, HE);
  if (p?.busy === BY && p.aboard) p.lives = WAITS[HOME]!;
};
/** You stand in front of him, or he can hear what you say. */
export const near = (world: World, metres: number): boolean => {
  const at = playerAt(world);
  const p = findPerson(world, HE);
  return at !== undefined && p !== undefined && !p.aboard && far(p, at) < metres;
};
