import { DEG, lerp, smoothstep, wrapAngle, type Entity, type World } from '#kernel/index.ts';
import type { Spot } from '#features/camera/api.ts';
import { depot } from '#features/cargo/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import {
  engage,
  findPerson,
  freeAt,
  gapTo,
  halt,
  letGo,
  walkTo,
  type Point,
  type Wall,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { Heavy, SACKS, type Seat } from './api.ts';

/** Oleg has got what he asked for, and sits down on it. He says he is only resting. */

const HE = 'oleg';
const BY = 'heavy';
const TOWN = 'sorrel';
/** The pile he sits on, `flour-big` in assets/places/freight.py: how high it is, and how far its sides are from its middle. */
const PILE = { high: 1.03, half: 0.48 } as const;
/** How far below him his feet are while he sits, metres. The ground is further down, so they dangle. */
const SEAT = 0.46;
/** He sits so far in from the edge, stands so far before it first, and his feet end up so far out from it. */
const IN = 0.17;
const BEFORE = 0.3;
const FEET = 0.42;
/** Room for his legs, metres. */
const LEGS = 0.18;
/** Seconds to get up there or down again, how long he stays, and how long he may take to get there. */
const HOPS = 0.75;
const STAYS = 75;
const WAITS = 25;
/** Nobody stays where a rotor comes this close, metres. */
const UNDER = 7;
/** You have gone, and do not see what he does. */
const GONE = 260;
/** Whoever has a look at him stands so far away, and so far to one side of where he looks. */
const VIEW = 3.7;
const ASIDE = 32 * DEG;
/** From a parked helicopter one walks over to him if he is no further off than this. */
const NEAR = 40;

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
/** So many metres from a spot in that direction. */
const off = (p: Point, heading: number, metres: number): Point => ({
  x: p.x + Math.sin(heading) * metres,
  z: p.z - Math.cos(heading) * metres,
});
const stand = (s: Pick<Seat, 'x' | 'z' | 'heading'>): Point => off(s, s.heading, PILE.half + BEFORE);

/** On the edge of one of his crates, with room for his legs, looking at whoever brought it if he can. */
const findSeat = (world: World, you: Point): Seat | undefined => {
  const place = world.define(PLACES, TOWN);
  if (!place.freight) return undefined;
  const cart: Wall = { ...standAt(place, place.freight), wide: 0.8, long: 1.65 };
  const piles = depot(world, TOWN).flatMap((c) =>
    'x' in c.at ? [{ ...c.at, id: c.id, look: c.look, wide: 2 * PILE.half, long: 2 * PILE.half }] : [],
  );
  let best: Seat | undefined;
  let least = Infinity;
  for (const pile of piles) {
    if (pile.look !== SACKS) continue;
    const others = [cart, ...piles.filter((q) => q !== pile)];
    for (let k = 0; k < 4; k++) {
      const seat = { crate: pile.id, x: pile.x, z: pile.z, heading: pile.heading + (k * Math.PI) / 2 };
      const feet = off(pile, seat.heading, PILE.half + FEET);
      if (others.some((w) => gapTo(w, feet) < LEGS) || !freeAt(world, stand(seat), 0.2, [HE])) continue;
      const turned = Math.abs(wrapAngle(Math.atan2(you.x - pile.x, pile.z - you.z) - seat.heading));
      for (const side of [-1, 1]) {
        const from = off(pile, seat.heading + side * ASIDE, VIEW);
        const bad = turned + (gapTo(cart, from) < 1.2 ? 0.6 : 0);
        if (bad < least && freeAt(world, from, 0.4, [HE])) [best, least] = [{ ...seat, from }, bad];
      }
    }
  }
  return best;
};

/** Nobody asks him to sit there any longer, or nobody sees it. */
export const getUp = (world: World): void => {
  const s = world.state(Heavy);
  const p = findPerson(world, HE);
  if (p?.busy === BY) {
    if (s.rests && 'crate' in s.rests && s.rests.at !== 'goes') {
      Object.assign(p, stand(s.rests));
      p.y = null;
    }
    letGo(world, HE, BY);
  }
  s.rests = null;
};

/** What he does from the moment on in which it is all there. */
export const rest = (world: World): void => {
  const s = world.state(Heavy);
  const r = s.rests;
  if (!r) return;
  const you = playerCraft(world);
  const at = you && world.need(you.entity, Body).p;
  const ago = world.time - r.since;
  const next = (now: 'up' | 'sits' | 'down'): void => {
    if ('crate' in r) s.rests = { ...r, at: now, since: world.time };
  };
  if (!at || far(at, world.define(PLACES, TOWN)) > GONE) {
    getUp(world);
    return;
  }

  if (!('crate' in r)) {
    // He may still be behind the cart.
    const p = engage(world, HE, BY);
    if (p) {
      const seat = findSeat(world, at);
      if (seat) s.rests = { ...seat, at: 'goes', since: world.time };
      else getUp(world);
    } else if (ago > WAITS) s.rests = null;
    return;
  }

  const p = findPerson(world, HE);
  if (p?.busy !== BY || !depot(world, TOWN).some((c) => c.id === r.crate)) {
    getUp(world);
    return;
  }
  const foot = stand(r);
  if (r.at === 'goes') {
    if (p.way.length === 0 && far(p, foot) < 0.25) {
      halt(p, r.heading);
      if (Math.abs(wrapAngle(r.heading - p.heading)) < 0.12) next('up');
    } else if (far(p.way.at(-1) ?? p, foot) > 0.1) walkTo(world, p, foot);
    if (ago > WAITS) getUp(world);
    return;
  }

  // With both hands behind him, up and back.
  const share = r.at === 'up' ? ago / HOPS : r.at === 'down' ? 1 - ago / HOPS : 1;
  const seat = off(r, r.heading, PILE.half - IN);
  const back = smoothstep(0.25, 1, share);
  p.x = lerp(foot.x, seat.x, back);
  p.z = lerp(foot.z, seat.z, back);
  p.y = world.use(Ground).height(foot.x, foot.z) + (PILE.high - SEAT) * smoothstep(0, 0.85, share);
  p.face = r.heading;
  p.rests = share > (r.at === 'down' ? 0.6 : 0.15) ? 'sits' : null;
  const over = you.craft.read;
  if (r.at === 'up' && share >= 1) next('sits');
  else if (r.at === 'sits' && (ago > STAYS || (!over.landed && over.height < 12 && far(at, p) < UNDER)))
    next('down');
  else if (r.at === 'down' && share <= 0) getUp(world);
};

/** While he is on his way there, too: whoever looks on needs a moment to walk over. */
export const sight = (world: World, craft: Entity): Spot | undefined => {
  const { rests } = world.state(Heavy);
  if (!rests || !('crate' in rests) || rests.at === 'down') return undefined;
  const { x, z, from } = rests;
  return far(world.need(craft, Body).p, rests) < NEAR ? { x, z, up: 0.4, from } : undefined;
};
