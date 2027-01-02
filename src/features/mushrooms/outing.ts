import { dist3, lerp3, set3, vec3, type Vec3, type World, wrapAngle } from '#kernel/index.ts';
import { dayOf, hourOf, isDark } from '#features/clock/api.ts';
import { alongIn, type Way } from '#features/crew/api.ts';
import '#features/earshot/api.ts';
import { Ground } from '#features/ground/api.ts';
import { finished, hoursSince, workingOn } from '#features/jobs/api.ts';
import {
  engage,
  findPerson,
  goTo,
  halt,
  letGo,
  rouse,
  sendHome,
  type PersonData,
} from '#features/people/api.ts';
import { PLACES, playerAt, type Place } from '#features/places/api.ts';
import { staysDry } from '#features/showers/api.ts';
import { sightBetween } from '#features/weather/api.ts';
import { Mushrooms, SEARCH, SHE, type Outing } from './api.ts';
import { nookFor } from './nook.ts';
import { circleOf, circlesFor, hintFor, REMEMBERS } from './where.ts';

export const TOWN = 'sorrel';
export const DAUGHTER = 'hedda';
/** She goes once her grandson has been home for a day, and then every third day or so, hours and days. */
const SETTLES = 20;
const EVERY = 3;
/** Between these hours she sets out, and for so many it has to stay dry. */
const LEAVES = [12.6, 16.3] as const;
const DRY = 6;
/** How far she goes, metres, and how far if half the town has been up there after she was last flown home. */
const NEAR = [450, 1000] as const;
const FAR = [800, 1500] as const;
/** From so far off nobody sees somebody come or go. */
const UNSEEN = 500;

/** What she brings home. Mushrooms do not like to be thrown about. */
export const BASKET = { kind: 'mushrooms', mass: 7, fragile: 0.55, condition: 1 } as const;

/** One sees a white umbrella from so far off, one more pair of eyes sees it from further, and a lantern at night. */
const SEES = { day: 180, lookout: 270, night: 300 } as const;
/** From behind, her own tree is in the way. */
const BEHIND = 0.45;
/** Seconds until you know that it was not a birch. */
const SURE = 1.2;

/** She knocks three times on her tree, and then she listens, seconds. One hears that from so far off, metres. */
const KNOCKS = { blows: 3, apart: 0.44, waits: 4.6, first: 1.4 } as const;
export const HEARD = 1400;
/** Rotor speed, below which one hears anything but the rotor. */
const QUIET = 0.4;
/** Where the stick meets the bark, metres above her feet. */
const HIGH = 1.25;

export const searching = workingOn(SEARCH);
type You = NonNullable<ReturnType<typeof playerAt>>;
interface Spot {
  readonly x: number;
  readonly z: number;
}
export const gap = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (from: Spot, to: Spot): number => Math.atan2(to.x - from.x, from.z - to.z);
const town = (world: World): Place => world.define(PLACES, TOWN);

const due = (world: World): boolean => {
  const { out, back, last } = world.state(Mushrooms);
  const hour = hourOf(world);
  return (
    !out &&
    !back &&
    hour >= LEAVES[0] &&
    hour <= LEAVES[1] &&
    dayOf(world) >= last + EVERY &&
    finished('casper.home')(world) &&
    hoursSince(world, 'casper.home') > SETTLES
  );
};

/** She has gone while nobody looked. Nobody ever sees her go. */
const go = (world: World): void => {
  const you = playerAt(world);
  const p = findPerson(world, SHE);
  if (!due(world) || p?.busy !== null || p.aboard) return;
  if (you && (gap(you, p) < UNSEEN || gap(you, town(world)) < UNSEEN)) return;
  if (!staysDry([TOWN], DRY)(world)) return;
  const s = world.state(Mushrooms);
  const day = dayOf(world);
  const rng = world.rng(SEARCH);
  const nook = nookFor(world, rng, town(world), s.told.length > 0 ? FAR : NEAR);
  if (!nook || (you && gap(you, nook.field) < UNSEEN) || !engage(world, SHE, SEARCH)) {
    // There is always another day.
    s.last = day - EVERY + 1;
    return;
  }
  const { x, z, heading } = nook.stands;
  Object.assign(p, { x, z, x0: x, z0: z, y: null, heading, way: [], face: heading + Math.PI, holds: null });
  s.last = day;
  s.out = {
    ...{ day, nook, circles: circlesFor(rng, nook), known: 0, looked: 0, seen: 0 },
    ...{ found: false, knock: null, walks: false },
  };
  world.emit('mushrooms:out', { day });
};

const eyes = vec3();
const from = vec3();
const at = vec3();
/** No hill lies between the two. */
const clear = (world: World, a: Vec3, b: Vec3): boolean => {
  const ground = world.use(Ground);
  for (let k = 0.08; k < 1; k += 0.08) {
    lerp3(at, a, b, k);
    if (ground.height(at.x, at.z) > at.y) return false;
  }
  return true;
};
/** You would see her from there. */
const inSight = (world: World, { nook }: Outing, you: You): boolean => {
  const { x, z, heading } = nook.stands;
  set3(eyes, x, world.use(Ground).height(x, z) + 1.9, z);
  set3(from, you.x, you.y + 1, you.z);
  const far = dist3(from, eyes);
  const reach = isDark(world) ? SEES.night : alongIn(world, you.entity) ? SEES.lookout : SEES.day;
  const before = Math.cos(wrapAngle(toward(nook.stands, you) - heading)) < 0.1;
  return (
    far < reach * (before ? 1 : BEHIND) && sightBetween(world, from, eyes) > far && clear(world, from, eyes)
  );
};

const wayTo = (you: You, to: Spot): Way => {
  const off = wrapAngle(toward(you, to) - you.craft.read.heading);
  const side = Math.abs(off);
  return side < Math.PI / 4 ? 'front' : side > (3 * Math.PI) / 4 ? 'behind' : off > 0 ? 'right' : 'left';
};

/** So quiet that one hears somebody knock on a tree. */
export const listens = (world: World): boolean => {
  const you = playerAt(world);
  return you?.craft.read.landed === true && you.craft.engine === 'off' && you.craft.read.rotor < QUIET;
};

/** Three knocks, and then she listens whether anybody answers. */
const knock = (world: World, out: Outing, p: PersonData): boolean => {
  const you = playerAt(world);
  const { stands, tree } = out.nook;
  if (!you || out.found || !listens(world) || gap(you, stands) > HEARD) {
    out.knock = null;
    return false;
  }
  out.knock ??= { next: world.time + KNOCKS.first, blow: -1 };
  halt(p, stands.heading);
  p.tool = 'stick';
  if (world.time >= out.knock.next) {
    const blow = (out.knock.blow + 1) % KNOCKS.blows;
    const near = { x: stands.x - tree.x, z: stands.z - tree.z };
    const k = tree.trunk / Math.hypot(near.x, near.z);
    const spot = { x: tree.x + near.x * k, z: tree.z + near.z * k };
    const y = world.use(Ground).height(spot.x, spot.z) + HIGH;
    world.emit('earshot:blow', { place: SEARCH, who: SHE, strikes: 'knock', ...spot, y });
    const waits = blow === KNOCKS.blows - 1 ? KNOCKS.waits : KNOCKS.apart;
    out.knock = { next: world.time + waits, blow };
  }
  p.hammer = { high: HIGH, next: out.knock.next };
  return true;
};

/** What she does up there all afternoon, as far as anybody can see. */
const waits = (world: World, out: Outing, p: PersonData): void => {
  const { stands } = out.nook;
  // Somebody has flown her away from there.
  if (p.order || p.aboard || gap(p, stands) > 130) return;
  if (!goTo(world, p, { x: stands.x, z: stands.z })) return;
  // Her basket stands beside her again.
  p.holds = null;
  const you = playerAt(world);
  rouse(world, SHE, 600);
  const knocks = knock(world, out, p);
  const dark = isDark(world);
  p.shows = !knocks && !dark;
  p.beacon = dark;
  if (knocks) return;
  p.tool = p.hammer = null;
  p.face = you && !you.craft.read.landed && gap(you, p) < 900 ? toward(p, you) : stands.heading + Math.PI;
};

const look = (world: World, out: Outing, dt: number): void => {
  const you = playerAt(world);
  if (!you || out.found) return;
  const { landed } = you.craft.read;
  out.seen = !landed && inSight(world, out, you) ? out.seen + dt : 0;
  if (landed ? gap(you, out.nook.stands) < 60 : out.seen > SURE) {
    out.found = true;
    const lookout = alongIn(world, you.entity) !== undefined;
    world.emit('mushrooms:found', { way: wayTo(you, out.nook.stands), lookout, dark: isDark(world) });
    return;
  }
  const c = circleOf(out);
  if (gap(you, c) > c.r + 200 || (landed && !listens(world))) return;
  out.looked += dt;
  const after = REMEMBERS[out.known];
  if (after === undefined || out.looked < after) return;
  const hint = hintFor(world, out, town(world));
  out.known++;
  world.emit('mushrooms:hint', { hint });
};

/** Nobody looks for her from the air any more. Oleg walks up with a lantern, and neither of them is seen on the way down. */
const fetched = (world: World, out: Outing, asleep = false): void => {
  const s = world.state(Mushrooms);
  const p = findPerson(world, SHE);
  const you = playerAt(world);
  if (!p || p.busy !== SEARCH) s.out = null;
  else if (p.aboard) {
    // She has sat in there when you changed your mind.
    if (you?.craft.read.landed && p.order === null) p.order = { to: 'leave' };
  } else if (you && gap(you, town(world)) < town(world).radius + 60 && gap(p, you) < 60) {
    s.out = null;
    letGo(world, SHE, SEARCH);
  } else if (asleep || !you || (gap(you, p) > UNSEEN && gap(you, town(world)) > UNSEEN)) {
    s.out = null;
    sendHome(world, p);
  } else waits(world, out, p);
};

/** After that hour somebody goes up on foot, unless you are on your way. */
const LATE = 19;
const given = (world: World, out: Outing): boolean =>
  !searching(world) && (dayOf(world) > out.day || hourOf(world) > LATE);

export const wander = (world: World, dt: number): void => {
  const { out } = world.state(Mushrooms);
  if (!out) {
    go(world);
    return;
  }
  if (!out.walks && given(world, out)) out.walks = true;
  if (out.walks) {
    fetched(world, out);
    return;
  }
  const p = engage(world, SHE, SEARCH);
  if (!p) return;
  waits(world, out, p);
  if (!searching(world)) return;
  for (const who of ['tilda', DAUGHTER]) rouse(world, who, 300);
  look(world, out, dt);
};

/** Hours went by. */
export const passed = (world: World): void => {
  const { out } = world.state(Mushrooms);
  if (!out) return;
  if (given(world, out)) out.walks = true;
  if (out.walks) fetched(world, out, true);
};
