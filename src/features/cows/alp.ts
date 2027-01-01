import { vec3, type World } from '#kernel/index.ts';
import { RUNA, BASKET } from '#features/arnica/api.ts';
import { between } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { addLoad, type SlungData } from '#features/hook/api.ts';
import { finished, hoursSince } from '#features/jobs/api.ts';
import { engage, letGo } from '#features/people/api.ts';
import { noPole, poleOf, rigging, rigOff, rigOn, setPole } from '#features/rig/api.ts';
import { said } from '#features/talk/api.ts';
import { cowOf, Cows, DOWN, loadKind, ORDER, Temper, type Who } from './api.ts';
import { inStall, post, seenFrom, stall } from './places.ts';
import { loose, slinged } from './sling.ts';
import { temperOf } from './temper.ts';

/** Who asks for Runa's time, and the name of her pole. */
const BY = 'cows';
export const POLE = 'cows';
/** She walks over to the pole when somebody is so near, and nobody sees from that far off which cow stands in the sling. */
const NEAR = 700;
const UNSEEN = 250;
/** So long after the flour she has them ready, and so long after one comes the next, hours. */
const FIRST = 12;
const AGAIN = 17;
/** When a cow can go down and still be milked at five, and for how long an offer stands. */
export const HOURS = [between(7.6, 11), between(13.1, 15.7)] as const;
export const LATE = [between(7.6, 11.5), between(13.1, 16.2)] as const;
/** When she stands ready. */
const READY = between(7, 16.4);

/** Whose turn it is. */
export const nextOne = (world: World): Who | undefined => {
  const { down } = world.state(Cows);
  return ORDER.find((who) => !down.includes(who));
};
/** Somebody has to come down, and nobody is on the way. */
export const due = (world: World): boolean =>
  finished(BASKET)(world) &&
  said('arnica.radio', 60)(world) &&
  hoursSince(world, BASKET) > FIRST &&
  hoursSince(world, DOWN) > AGAIN &&
  world.state(Cows).hand === null &&
  nextOne(world) !== undefined;

/** She stands where she should. */
const kept = (world: World): boolean => {
  const s = slinged(world);
  return s !== undefined && s.who === nextOne(world) && loose(s) && inStall(world, s.body.p);
};
/** She does, or could without anybody seeing how she got there. */
export const canBe = (world: World): boolean => kept(world) || seenFrom(world, stall(world)) > UNSEEN;

/** The next one stands in the sling, and a pole beside her. */
export const fetch = (world: World): void => {
  const who = nextOne(world);
  if (!who || kept(world)) return;
  const s = world.state(Cows);
  if (s.sling) world.despawn(s.sling.load);
  const { x, z, heading } = stall(world);
  const load = addLoad(world, loadKind(who), vec3(x, world.use(Ground).height(x, z), z), heading);
  world.add(load, Temper, temperOf(cowOf(who), who));
  s.sling = { who, load };
  setPole(world, POLE, post(world));
};
/** Every now and then, while nobody looks: whoever is not wanted in the sling is back with the others. */
export const tidy = (world: World, busy: boolean, asleep = false): void => {
  const s = world.state(Cows);
  const one = slinged(world);
  const hidden = asleep || seenFrom(world, one?.body.p ?? stall(world)) > UNSEEN;
  if (busy || s.hand !== null || !hidden || (one && !loose(one))) return;
  if (due(world) && READY(world)) {
    fetch(world);
    return;
  }
  if (s.sling) world.despawn(s.sling.load);
  s.sling = null;
  noPole(world, POLE);
};

const holding = (slung: SlungData): boolean => slung.craft !== null || slung.up;
/** Ten times a second: Runa stands beside her and holds the ring up, for as long as somebody is to come for it. */
export const hang = (world: World, yours: boolean): void => {
  const one = slinged(world);
  const task = one && rigging(world, one.entity);
  if (yours && one && loose(one) && inStall(world, one.body.p) && seenFrom(world, one.body.p) < NEAR) {
    if (task?.does === 'clears') rigOff(world, one.entity);
    if (rigging(world, one.entity) || !engage(world, RUNA, BY)) return;
    const stand = post(world);
    if (!poleOf(world, POLE)) setPole(world, POLE, stand);
    rigOn(world, { who: RUNA, by: BY, load: one.entity, stand, pole: POLE });
    return;
  }
  // What she is at once it hangs is over by itself when the helicopter has gone.
  if (one && task && holding(one.slung)) return;
  if (one && task) rigOff(world, one.entity);
  letGo(world, RUNA, BY);
};
