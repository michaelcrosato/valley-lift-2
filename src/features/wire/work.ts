import { dist3, vec3, type Entity, type Vec3, type World } from '#kernel/index.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { footing, Ground } from '#features/ground/api.ts';
import { footprint } from '#features/hook/api.ts';
import { bankAt, BRACKETS, onRoad, ROAD, type Bank } from '#features/narrows/api.ts';
import { HOME } from '#features/outfit/api.ts';
import {
  board,
  engage,
  findPerson,
  gapTo,
  halt,
  handOf,
  HANGS,
  homeOf,
  HURRY,
  leave,
  letGo,
  nearSide,
  reachTo,
  seated,
  stepOf,
  WALK,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { rigging, rigOff, rigOn } from '#features/rig/api.ts';
import { Wire, WOUND, type Hers, type His, type WireData } from './api.ts';
import {
  bankOf,
  besideEnd,
  drumOf,
  far,
  guideOf,
  inCamp,
  kept,
  loose,
  missing,
  stands,
  toward,
  type Drum,
} from './drum.ts';
import { across } from './paying.ts';
import { arrived, BY, HE, send, SHE } from './people.ts';
import { moveTop } from './table.ts';

/** Seconds to pull the end off the drum and when it is in their hand, and to make it fast on an iron arm. */
const TAKES = { long: 1.5, at: 0.7 } as const;
const TIES = 8;
/** She pulls the wire tight first, with both arms. */
const PULLS = 5;
/** A helicopter has to stand so long before anybody opens its door. */
const RESTS = 0.8;
/** Metres from Ylva at which its wind does not matter any more, along the ground and in the air. */
const CLEAR = { away: 24, over: 42 } as const;
/** Where Emil stands when there is nothing left to do but hold on to his end. */
export const STAYS = onRoad(-2.1, 35.4, -14);
/** Seconds you stand beside the drum before anybody tells you that it is too far. */
const TELLS = 0.6;

/** Who hooks the drum on where it stands now. */
export const hooker = (world: World, d: Drum): 'dagny' | typeof HE =>
  inCamp(world, d.body.p) ? 'dagny' : HE;

/** The wire is not on the drum only, but its end has not been made fast yet either: whoever has it lets go. */
const lets = (world: World, s: WireData, p: PersonData): void => {
  if (s.strung && !s.strung.tied) {
    world.emit('wire:off', { out: s.strung.out, tied: false });
    s.strung = null;
  }
  p.hand = null;
  p.works = null;
};

const his = (world: World, s: WireData, d: Drum): void => {
  const p = engage(world, HE, BY);
  const you = playerAt(world);
  if (!p || !you) return;
  const { does } = s.his;
  const now = (does: His): void => {
    s.his = { does, since: world.time };
  };
  const rests = !you.craft.wrecked && you.craft.read.landed && you.craft.read.landedFor > RESTS;
  const bank = bankOf(d);
  const tied = s.strung?.tied === true;

  switch (does) {
    case 'waits':
      if (p.aboard) {
        if (seated(p, you.entity)) now('rides');
      } else if (rests && you.place === HOME && p.order === null) board(p, you.entity);
      return;
    case 'rides': {
      if (!p.aboard) {
        now('waits');
        return;
      }
      if (!rests) {
        s.short = 0;
        return;
      }
      const wanted = (bank === 'far' && !tied) || (loose(d) && bank !== 'hers' && hooker(world, d) === HE);
      if (!stands(d) || !wanted) return;
      const by = missing(world, d, you.entity);
      if (by > 0) {
        if (s.short === 0 && you.craft.read.landedFor > TELLS && by < 40) {
          s.short = by;
          world.emit('wire:short', { by });
        }
        return;
      }
      s.short = 0;
      leave(p, doorBy(world, d, you.entity));
      now('leaves');
      return;
    }
    case 'leaves':
      if (!p.aboard) now(bank === 'far' && !tied ? 'goes' : 'hooks');
      else if (!you.craft.read.landed && p.aboard.inside >= 1) {
        p.order = null;
        now('rides');
      }
      return;
    case 'goes': {
      if (bank !== 'far') {
        now('stays');
        return;
      }
      const at = besideEnd(world, d, p);
      if (!arrived(p, at)) {
        send(world, p, at, HURRY * 0.7);
        return;
      }
      halt(p, at.heading);
      now('takes');
      return;
    }
    case 'takes':
    case 'brings':
    case 'ties':
      // It has gone up again, and he is not going with it.
      if (bank !== 'far') {
        lets(world, s, p);
        now('stays');
        return;
      }
      fasten(world, p, 'far', { does, since: s.his.since }, now, () => {
        now(loose(d) ? 'hooks' : 'stays');
      });
      return;
    case 'hooks':
      if (d.slung.craft !== null) {
        if (!rigging(world, d.entity))
          now(bankAt({ x: p.x, y: p.y ?? 0, z: p.z }) === 'far' ? 'stays' : 'boards');
      } else if (stands(d)) rigOn(world, { who: HE, by: BY, load: d.entity, stand: tied ? STAYS : null });
      return;
    case 'boards':
      if (seated(p, you.entity)) now('rides');
      else if (loose(d) && !p.aboard) {
        p.order = null;
        now('hooks');
      } else if (rests && !p.aboard && p.order === null) board(p, you.entity);
      return;
    case 'stays':
      if (bank === 'far' && (rests || far(you, d.body.p) > CLEAR.away)) {
        if (!tied) now('goes');
        else if (loose(d)) now('hooks');
      } else if (!arrived(p, STAYS)) send(world, p, STAYS, WALK);
      else p.face = toward(p, tied ? d.body.p : you);
  }
};

type Fastens = 'takes' | 'brings' | 'ties';
/** The door he gets out by: the one beside the drum, unless the drum is in the way there. */
const doorBy = (world: World, d: Drum, craft: Entity): Point => {
  const body = world.need(craft, Body);
  const { cabin } = world.define(AIRFRAMES, world.need(craft, Craft).airframe);
  const side = nearSide(body, d.body.p);
  if (!cabin) return d.body.p;
  const step = stepOf(body, cabin, side);
  const free = gapTo(footprint(world, d.entity), step) > 0.35 && footing(world, { ...step, y: d.body.p.y });
  return free ? step : stepOf(body, cabin, side === 1 ? -1 : 1);
};

/** Takes the end off the drum, brings it to the iron arm, and makes it fast there. */
const fasten = (
  world: World,
  p: PersonData,
  bank: Bank,
  { does, since }: { readonly does: Fastens; readonly since: number },
  now: (does: Fastens) => void,
  then: () => void,
): void => {
  const arm = BRACKETS[bank];
  const time = world.time - since;
  if (does === 'takes') {
    if (time < TAKES.long) return;
    world.emit('wire:taken', { who: p.who, bank });
    now('brings');
  } else if (does === 'brings') {
    if (!arrived(p, arm.stand)) {
      send(world, p, arm.stand, WALK * 0.9);
      return;
    }
    halt(p, arm.stand.heading);
    p.hand = null;
    now('ties');
  } else if (time < TIES) {
    const does = bank === 'hers' && time < PULLS ? 'haul' : 'twist';
    if (p.works?.does !== does)
      p.works = { does, high: arm.at.y - ROAD, until: since + (does === 'haul' ? PULLS : TIES) };
  } else {
    p.works = null;
    p.hand = null;
    const { strung } = world.state(Wire);
    if (strung) strung[bank === 'far' ? 'tied' : 'fast'] = true;
    world.emit('wire:tied', { who: p.who, bank });
    then();
  }
};

const hers = (world: World, s: WireData, d: Drum): void => {
  const { does } = s.hers;
  if (does === 'done') return;
  const now = (next: Hers): void => {
    s.hers = { does: next, since: world.time };
  };
  if (does === 'waits') {
    if (!s.strung?.tied || !loose(d) || bankOf(d) !== 'hers') return;
    // Nobody ties a knot under a helicopter.
    const you = playerAt(world);
    if (you && !you.craft.read.landed && far(you, d.body.p) < CLEAR.away && you.y - ROAD < CLEAR.over) return;
    if (engage(world, SHE, BY)) now('goes');
    return;
  }
  const p = engage(world, SHE, BY);
  if (!p) return;
  switch (does) {
    case 'goes': {
      // Nobody climbs down after it.
      if (stands(d) && bankOf(d) !== 'hers') {
        letGo(world, SHE, BY);
        now('waits');
        return;
      }
      const at = besideEnd(world, d, p);
      if (!arrived(p, at)) {
        send(world, p, at, HURRY * 0.7);
        return;
      }
      halt(p, at.heading);
      now('takes');
      return;
    }
    case 'takes':
    case 'brings':
    case 'ties':
      fasten(world, p, 'hers', { does, since: s.hers.since }, now, () => {
        now('returns');
      });
      return;
    case 'returns': {
      const post = homeOf(world, p);
      if (post && !arrived(p, post)) {
        send(world, p, post, WALK);
        return;
      }
      letGo(world, SHE, BY);
      now('done');
    }
  }
};

/** In the camp it is Dagny who hooks it on. It was her table, so she clears it, and sees it off. */
const dagny = (world: World, s: WireData, d: Drum): void => {
  if (!moveTop(world, 'awning')) return;
  const wanted = loose(d) && hooker(world, d) === 'dagny' && !s.strung;
  if (wanted) {
    if (rigging(world, d.entity) || !engage(world, 'dagny', BY)) return;
    rigOn(world, { who: 'dagny', by: BY, load: d.entity, stand: waitsAt(world, d) });
  } else if (!rigging(world, d.entity)) letGo(world, 'dagny', BY);
};
/** On the far side of the drum, where the rotor does not reach. */
const waitsAt = (world: World, d: Drum): Point => {
  const pad = homeOf(world, { who: 'dagny', lives: { place: HOME, home: 'guest' } });
  const to = pad ? toward(d.body.p, pad) : 0;
  return { x: d.body.p.x + Math.sin(to) * 2.2, z: d.body.p.z - Math.cos(to) * 2.2 };
};

/** Everybody goes on with what they were at. `yours` while the job is on. */
export const work = (world: World, yours: boolean): void => {
  const s = world.state(Wire);
  const d = drumOf(world);
  if (s.top.spare && moveTop(world, 'awning')) letGo(world, 'dagny', BY);
  if (!d) return;
  if (yours) {
    dagny(world, s, d);
    his(world, s, d);
  } else if (s.top.on !== 'crates' && !s.top.spare && moveTop(world, kept(world) ? 'drum' : 'awning'))
    letGo(world, 'dagny', BY);
  hers(world, s, d);
};

/** Nobody has anything to do with it any more. A wire that hangs across the gap stays there. */
export const stopWork = (world: World): void => {
  const s = world.state(Wire);
  const d = drumOf(world);
  if (d) rigOff(world, d.entity);
  const p = findPerson(world, HE);
  if (s.strung && !s.strung.tied && p) lets(world, s, p);
  for (const who of [HE, 'dagny']) letGo(world, who, BY);
};

/** Hands do not jump, and the wire that is in one comes along. */
export const hands = (world: World): void => {
  const s = world.state(Wire);
  const d = drumOf(world);
  if (!d) return;
  for (const [who, bank, { does, since }] of [
    [HE, 'far', s.his],
    [SHE, 'hers', s.hers],
  ] as const) {
    if (does !== 'takes' && does !== 'brings' && does !== 'ties') continue;
    const p = findPerson(world, who);
    if (!p || p.busy !== BY) continue;
    const arm = BRACKETS[bank].at;
    const time = world.time - since;
    const reached = does !== 'takes' || time > TAKES.at;
    if (does !== 'ties') reachTo(p, does === 'takes' && time < TAKES.at + 0.1 ? ON_DRUM : HANGS);
    const at: Vec3 = does === 'ties' ? { ...arm } : handOf(p, p.y ?? world.use(Ground).height(p.x, p.z));
    if (bank === 'far') {
      if (!reached) continue;
      const out = dist3(guideOf(vec3(), d), at) * 1.03 + 0.25;
      s.strung ??= { first: at, tied: false, last: null, fast: false, out };
      s.strung.first = at;
      s.turned += (out - s.strung.out) / WOUND.radius;
      s.strung.out = out;
    } else if (s.strung && reached) {
      s.strung.last = at;
      // Hand over hand, until it hangs as it should.
      const most = across(s.strung.first, arm);
      const now = Math.max(dist3(s.strung.first, at) * 1.0005, s.strung.out);
      s.strung.out = does === 'ties' ? now + (most - now) * Math.min(1, time / PULLS) ** 2 : now;
    }
  }
};
/** Where the end of the wire is tucked in, in the axes of whoever stands before it. */
const ON_DRUM: Vec3 = { x: 0.06, y: 1.02, z: -0.52 };
