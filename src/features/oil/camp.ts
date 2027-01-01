import { smoothstep, TAU, vec3, type World } from '#kernel/index.ts';
import { reached } from '#features/casper/api.ts';
import { hourOf } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { addLoad, Slung } from '#features/hook/api.ts';
import { finished, hoursSince } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { engage, freeAt, letGo, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { noPole, poleOf, rigging, rigOff, rigOn, setPole } from '#features/rig/api.ts';
import { inStock } from '#features/stock/api.ts';
import { WIRE } from '#features/wire/api.ts';
import { DRUM, DRUMS, LIGHT, Oil, OIL, TOWN } from './api.ts';
import { loose, netOf, whole, type Net } from './net.ts';
import { BY } from './roll.ts';
import { far } from './way.ts';

/** On the grass ahead of the pad, in the axes of the camp: the net, and the pole where she wants the helicopter. */
const NET = { x: 0.3, z: -16.1, turn: 8 } as const;
const POST = { x: 0, z: -13, turn: 0 } as const;
const POLE = 'oil';
/** From the net to her pole, metres: the line gets as far, and what hangs there does not swing into her. */
const APART = 3.1;
/** Whatever stands so near to the camp is Dagny's business. */
const CAMP = 45;
/** She gets ready when somebody is about to come for it, and nobody sees from this far off what comes and goes. */
const NEAR = 160;
const UNSEEN = 250;
/** Hours of the day at which the net stands ready, and the day before it is wanted again. */
const READY = [12.6, 18.4] as const;
const AGAIN = 20;

export const inCamp = (world: World, at: Point): boolean => far(world.define(PLACES, HOME), at) < CAMP;
/** Metres from the player's helicopter to there, or a very long way if nobody plays. */
export const seenFrom = (world: World, at: Point): number => {
  const you = playerCraft(world);
  return you ? far(world.need(you.entity, Body).p, at) : Infinity;
};

/** Casper is at home, the telegraph has been seen to, and there is not enough left for another evening. */
export const due = (world: World): boolean =>
  onNet(TOWN)(world) &&
  reached('home')(world) &&
  finished(WIRE)(world) &&
  hoursSince(world, LIGHT) > AGAIN &&
  inStock(world, TOWN, OIL) < DRUM / 2;
/** And it could be there by now. */
const wanted = (world: World): boolean => {
  const h = hourOf(world);
  return due(world) && h > READY[0] && h < READY[1];
};

/** A whole one stands in the camp. */
const kept = (world: World): boolean => {
  const n = netOf(world);
  return n !== undefined && whole(n.slung) === DRUMS && loose(n) && inCamp(world, n.body.p);
};
/** There is one in the camp, or somebody could bring one there without being seen. */
export const inCampBy = (world: World): boolean =>
  kept(world) || seenFrom(world, world.define(PLACES, HOME)) > UNSEEN;
/** Sees to it that there is one, and a pole beside it. */
export const restock = (world: World): void => {
  if (kept(world)) return;
  const pad = world.define(PLACES, HOME);
  const { x, z, heading } = standAt(pad, NET);
  const s = world.state(Oil);
  s.net = addLoad(world, OIL, vec3(x, world.use(Ground).height(x, z), z), heading);
  s.unload = null;
  setPole(world, POLE, standAt(pad, POST));
};
/** Every now and then, while nobody looks: nets that are of no use any more are gone, and the next one is there. */
export const tidy = (world: World, busy: boolean, asleep = false): void => {
  const s = world.state(Oil);
  const hidden = (at: Point): boolean => asleep || seenFrom(world, at) > UNSEEN;
  for (const [e, slung, body] of world.query(Slung, Body)) {
    if (slung.kind !== OIL || slung.up || slung.craft !== null || !hidden(body.p)) continue;
    if (e === s.net) {
      if (busy || (s.unload ? !s.unload.over : kept(world))) continue;
      s.net = null;
      s.unload = null;
    }
    world.despawn(e);
  }
  if (busy || !hidden(world.define(PLACES, HOME))) return;
  if (wanted(world)) restock(world);
  else if (!kept(world)) noPole(world, POLE);
};

const found = new WeakMap<World, { readonly at: Point; readonly post: Point & { heading: number } }>();
/** Where she wants the helicopter: over her pole. If the net has been put down elsewhere, beside it, where there is room. */
export const postOf = (world: World, { body: { p } }: Pick<Net, 'body'>): Point & { heading: number } => {
  const pad = world.define(PLACES, HOME);
  const usual = standAt(pad, POST);
  if (far(p, standAt(pad, NET)) < 1) return usual;
  const last = found.get(world);
  if (last && far(last.at, p) < 0.3) return last.post;
  const ground = world.use(Ground);
  let post = usual;
  let least = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const at = { x: p.x + Math.sin(a) * APART, z: p.z - Math.cos(a) * APART, heading: usual.heading };
    const slope = Math.abs(ground.height(at.x, at.z, p.y + 2) - p.y);
    const trees = ground.trees(at.x, at.z, 12).reduce((n, t) => n + smoothstep(12, 6, far(t, at)), 0);
    const cost = far(at, pad) * 0.2 + slope + trees * 4 + (freeAt(world, at, 1, ['dagny']) ? 0 : 20);
    if (cost < least) [post, least] = [at, cost];
  }
  found.set(world, { at: { x: p.x, z: p.z }, post });
  return post;
};

/** Ten times a second: Dagny stands there and holds it up, for as long as somebody is to come for it. */
export const hang = (world: World, yours: boolean): void => {
  const n = netOf(world);
  const task = n && rigging(world, n.entity);
  if (yours && n && loose(n) && inCamp(world, n.body.p) && seenFrom(world, n.body.p) < NEAR) {
    if (task?.does === 'clears') rigOff(world, n.entity);
    if (rigging(world, n.entity) || !engage(world, 'dagny', BY)) return;
    const stand = postOf(world, n);
    if (!poleOf(world, POLE)) setPole(world, POLE, stand);
    rigOn(world, { who: 'dagny', by: BY, load: n.entity, stand, pole: POLE });
    return;
  }
  // What she is at once it hangs is over by itself when the helicopter has gone.
  if (n && task && !loose(n)) return;
  if (n && task) rigOff(world, n.entity);
  letGo(world, 'dagny', BY);
};
