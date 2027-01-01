import {
  approach,
  clamp,
  quatToHeading,
  rotate3,
  TICK,
  vec3,
  wrapAngle,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { nearestRiver } from '#world/river.ts';
import { toSite } from '#world/site.ts';
import { Afloat, hookOn } from '#features/hook/api.ts';
import {
  board,
  climbOn,
  engage,
  findPerson,
  halt,
  HURRY,
  leave,
  paceTo,
  reachTo,
  seated,
  standsOn,
  TIP,
  type DeckSpot,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { above, calls, holdUp, RESTS, TAKES, TOOL, type Above } from '#features/rig/api.ts';
import { Ferry, type FerryData, type His } from './api.ts';
import { isThere, type Boat } from './boat.ts';
import { arrived, BY, OLEG, send, toward } from './crew.ts';
import { HULL } from './hull.ts';
import { LINE_HIGH } from './rope.ts';
import { launch } from './visit.ts';
import { catcher, far, postAt, THROWS, type Bank } from './water.ts';

/** What he does from the day on which he asks for you until she is where she was. */

const TOWN = 'sorrel';
/** A helicopter has to stand so long before anybody opens its door. */
const RESTED = 0.8;
/** So far he walks over a bank of stones, metres, and from so far off nobody has to be told that it is too far. */
const WALKS = 45;
const TELLS = 260;
/** The rope, as he carries it. */
const COIL = { kind: 'rope', mass: 14, fragile: 0, condition: 1, shouldered: true } as const;

/** Where he stands in her, in her own axes: with a pole at the bow, with a bucket, with nothing to do, and with a rope. */
const AT = {
  bow: { x: -0.05, z: -1.5, turn: 0 },
  bails: { x: 0.45, z: 1.05, turn: Math.PI / 2 },
  rests: { x: -0.4, z: 1.5, turn: 0 },
  back: { x: 0, z: 2, turn: 0 },
  hauls: { x: 0.72, z: 0, turn: Math.PI / 2 },
  climbs: { x: -0.55, z: 0.5, turn: 0 },
} as const satisfies Record<string, DeckSpot>;
/** So near a helicopter is coming for her, metres along the ground and above it. */
const COMES = { away: 30, high: 24 } as const;
/** Skids lower than this over his head, and how high they have to be before he comes back. */
const DUCKS = { low: 1.42, under: 3, back: 1.8 } as const;

/** Seconds for a bucket, when in that it goes over the side, and kilograms in it: more when it only has to be dipped in. */
export const BUCKET = { long: 1.35, over: 0.64, least: 9, share: 1 / 80 } as const;
/** With so much in her he starts, and with so much he stops. */
const WET = { starts: 14, stops: 1.5 } as const;
/** And with so much on the way he says something, and then something else. */
const SAYS = { wet: 110, full: 2300 } as const;

/** Seconds he swings a coil of rope before he lets go, how long it is in the air, and when he is done looking after it. */
export const THROW = { swings: 1, flies: 1.1, looks: 2.3 } as const;
/** She has to lie so still, m/s, for so many seconds before he throws. */
const STILL = { speed: 1, long: 1 } as const;

/** Somewhere on her boards, in the world. */
const onBoard = ({ body: { p, q } }: Boat, at: Pick<DeckSpot, 'x' | 'z'>, y = HULL.deck): Vec3 => {
  const o = rotate3(vec3(), q, vec3(at.x, y, at.z));
  return vec3(p.x + o.x, p.y + o.y, p.z + o.z);
};
/** Beside her on the dry side, where one gets in. */
const gunwale = (b: Boat): Point => onBoard(b, { x: -HULL.wide / 2 - 0.42, z: AT.climbs.z });

/** So many metres are missing on foot from there to her. On the other bank, all of them. */
const missing = (b: Boat, you: Point): number => {
  const out = (p: Point): number => {
    const { sample: s } = nearestRiver(p.x, p.z);
    return (p.x - s.x) * s.dz - (p.z - s.z) * s.dx;
  };
  const metres = far(you, b.body.p);
  return out(you) * out(b.body.p) > 0 ? Math.max(0, metres - WALKS) : metres;
};

/** With the pole up under the hook, or whatever else has to be done before somebody pulls. */
const offerRing = (world: World, s: FerryData, b: Boat, p: PersonData): void => {
  const c = over(world, b, p);
  if (!c || c.away > COMES.away || c.high > COMES.high) {
    if (p.tool) lower(s, b, p);
    bail(world, s, b, p);
    return;
  }
  if (p.works?.does === 'bail') p.works = null;
  const low = c.skids < (p.deck!.z > 0.5 ? DUCKS.back : DUCKS.low) && c.away < DUCKS.under;
  const said = calls(world, s.calls, ringAt(b), c);
  if (said) world.emit('rig:wants', { who: OLEG, load: b.entity, craft: c.craft, ...said });
  if (low) {
    lower(s, b, p);
    paceTo(p, AT.back);
  } else if (!p.tool && paceTo(p, AT.bow)) {
    p.tool = TOOL;
    p.works = { does: 'hoist', high: RESTS, until: 0 };
    b.slung.held = true;
    world.emit('rig:took', { who: OLEG, load: b.entity });
  }
};
const lower = (s: FerryData, b: Boat, p: PersonData): void => {
  p.tool = null;
  p.works = null;
  b.slung.held = false;
  s.on = 0;
};
/** Where the ring is over when he stands at the bow with it, at the height of her boards. */
export const ringAt = (b: Boat): Vec3 => onBoard(b, { x: AT.bow.x + TIP.x, z: AT.bow.z + TIP.z });
const over = (world: World, b: Boat, p: PersonData): Above | undefined =>
  above(world, ringAt(b), p.y ?? b.body.p.y);

const bail = (world: World, s: FerryData, b: Boat, p: PersonData): void => {
  const { aboard } = world.need(b.entity, Afloat);
  const at = p.works?.does === 'bail';
  if (aboard < (at ? WET.stops : WET.starts)) {
    p.works = null;
    s.wet = 0;
    paceTo(p, AT.rests);
  } else if (paceTo(p, AT.bails) && !at) p.works = { does: 'bail', high: 0.5, turned: 0, until: 0 };
  if (s.at !== 'river') return;
  const now = aboard > SAYS.full ? 2 : aboard > SAYS.wet ? 1 : 0;
  if (now <= s.wet) return;
  s.wet = now;
  world.emit('ferry:wet', { aboard, full: now === 2 });
};

/** The next bank that a rope has to go to. */
export const nextBank = (s: FerryData): Bank | null =>
  s.ends.teasel === null ? 'teasel' : s.ends.sorrel === null ? 'sorrel' : null;
/** Where it is thrown to there: to somebody's feet, or over a post. */
export const targetAt = (to: Bank): Point => (to === 'teasel' ? catcher(to) : postAt(to));
/** She is near enough, and lies still enough. */
const canThrow = (s: FerryData, b: Boat, seconds: number): boolean => {
  const to = nextBank(s);
  const { p, v } = b.body;
  const close =
    to !== null &&
    (to === 'sorrel' || s.theirs.does === 'stands') &&
    far(p, targetAt(to)) < THROWS &&
    Math.hypot(v.x, v.z) < STILL.speed;
  s.still = close ? s.still + seconds : 0;
  return s.still >= STILL.long;
};
const throwsFrom = (b: Boat, to: Bank): DeckSpot => {
  const at = toSite({ ...b.body.p, heading: quatToHeading(b.body.q) }, targetAt(to).x, targetAt(to).z);
  const x = at.x > 0 ? 0.6 : -0.6;
  return { x, z: -0.5, turn: wrapAngle(Math.atan2(at.x - x, -at.z - 0.5)) };
};

/** Ten times a second. */
export const his = (world: World, b: Boat, seconds: number): void => {
  const s = world.state(Ferry);
  const p = engage(world, OLEG, BY);
  const you = playerAt(world);
  if (!p || !you) return;
  const now = (does: His): void => {
    s.his = { does, since: world.time };
  };
  const { does, since } = s.his;
  const { landed, landedFor } = you.craft.read;
  const rests = !you.craft.wrecked && landed && landedFor > RESTED;
  switch (does) {
    case 'waits':
      if (p.aboard) {
        if (seated(p, you.entity)) now('rides');
      } else if (p.holds?.kind !== COIL.kind) p.holds = { ...COIL };
      else if (rests && you.place === TOWN && p.order === null) board(p, you.entity);
      return;
    case 'rides': {
      if (!p.aboard) {
        now('waits');
        return;
      }
      const by = rests ? missing(b, you) : 0;
      if (by > 0) {
        if (s.short === 0 && by < TELLS) {
          s.short = by;
          world.emit('ferry:short', { by });
        }
        return;
      }
      s.short = 0;
      if (!rests) return;
      leave(p, b.body.p);
      now('leaves');
      return;
    }
    case 'leaves':
      if (!p.aboard) now('goes');
      else if (!landed && p.aboard.inside >= 1) {
        p.order = null;
        now('rides');
      }
      return;
    case 'goes': {
      const at = gunwale(b);
      if (!arrived(p, at)) {
        send(world, p, at, HURRY * 0.72);
        return;
      }
      halt(p, toward(p, b.body.p));
      climbOn(world, p, b.entity, AT.climbs, HULL.deck, HULL.sides);
      now('climbs');
      return;
    }
    case 'climbs':
      if (!standsOn(p, b.entity)) return;
      p.holds = null;
      world.emit('ferry:climbed', { who: OLEG });
      now('aboard');
      return;
    case 'aboard':
      if (s.at === 'river' && canThrow(s, b, seconds)) {
        if (p.tool) lower(s, b, p);
        p.works = null;
        now('throws');
      } else if (b.slung.craft === null) offerRing(world, s, b, p);
      else bail(world, s, b, p);
      return;
    case 'throws': {
      const to = nextBank(s);
      if (!to) return;
      const time = world.time - since;
      if (!s.thrown) {
        // He takes his time to stand right.
        if (!paceTo(p, throwsFrom(b, to))) s.his.since = world.time;
        else if (time > THROW.swings) {
          s.thrown = { to, since: world.time };
          world.emit('ferry:thrown', { to });
        }
        return;
      }
      if (time < THROW.swings + THROW.looks) return;
      p.hand = null;
      s.still = 0;
      if (to === 'teasel') {
        now('aboard');
        return;
      }
      s.thrown = null;
      s.ends.sorrel = world.time;
      world.emit('ferry:tied', { at: to });
      now('hauls');
      return;
    }
    case 'hauls':
      if (!paceTo(p, AT.hauls)) return;
      p.works ??= { does: 'haul', high: LINE_HIGH, until: 0 };
      s.pulled ??= { to: 'sorrel', how: 'beside' };
      if (!isThere(world, b)) return;
      p.works = null;
      world.emit('ferry:held', { at: 'sorrel' });
      now('holds');
      return;
    case 'holds':
      paceTo(p, AT.hauls);
      if (b.slung.craft === null) launch(world);
  }
};

const BACK: Vec3 = { x: 0.36, y: 0.74, z: 0.22 };
const AHEAD: Vec3 = { x: 0.2, y: 1.72, z: -0.52 };
/** His hands, every tick: the pole follows a hook, a bucket fills and empties, and a rope flies. */
export const hands = (world: World, b: Boat): void => {
  const s = world.state(Ferry);
  const p = findPerson(world, OLEG);
  if (p?.busy !== BY || !standsOn(p, b.entity)) return;
  if (s.his.does === 'throws') {
    const time = world.time - s.his.since;
    if (!s.thrown)
      reachTo(p, time < THROW.swings - 0.22 ? BACK : AHEAD, time < THROW.swings - 0.22 ? 2.4 : 7);
    else reachTo(p, { x: 0.27, y: 1, z: -0.3 }, 1.6);
    return;
  }
  const { works } = p;
  if (works?.does === 'bail') {
    const before = works.turned ?? 0;
    works.turned = before + TICK / BUCKET.long;
    if (Math.floor(works.turned - BUCKET.over) <= Math.floor(before - BUCKET.over)) return;
    const wet = world.need(b.entity, Afloat);
    wet.aboard = Math.max(0, wet.aboard - BUCKET.least - wet.aboard * BUCKET.share);
    if (s.at === 'river') s.buckets++;
    world.emit('ferry:bailed', { aboard: wet.aboard });
    return;
  }
  if (p.tool !== TOOL || !b.slung.held || !p.deck) return;
  const c = over(world, b, p);
  const size = p.size ?? 1;
  let to: DeckSpot = AT.bow;
  if (c && c.away < 2.8) {
    const at = toSite({ ...b.body.p, heading: quatToHeading(b.body.q) }, c.hook.x, c.hook.z);
    to = {
      x: clamp(at.x - TIP.x * size, -1, 1),
      z: clamp(at.z - TIP.z * size, -2.2, 0.9),
      turn: 0,
    };
  }
  p.deck.to = { ...to, turn: approach(p.deck.turn, 0, TICK) };
  s.on = holdUp(p, b.slung, p.y ?? 0, c, s.on);
  if (!c || s.on < TAKES || !hookOn(world, c.craft, b.entity)) return;
  lower(s, b, p);
  world.emit('rig:on', { who: OLEG, load: b.entity, craft: c.craft });
};
