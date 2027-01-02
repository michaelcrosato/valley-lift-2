import type { World } from '#kernel/index.ts';
import { addCrate, depot, Hold } from '#features/cargo/api.ts';
import { between, dayOf } from '#features/clock/api.ts';
import { AIRFRAMES } from '#features/flight/api.ts';
import { Coats } from '#features/heron/api.ts';
import { idle, Jobs } from '#features/jobs/api.ts';
import { book, HOME, Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { said } from '#features/talk/api.ts';
import { TEASEL } from '#features/teasel/api.ts';
import { tubIn } from './brush.ts';
import { colourOf, kindOf, paintIn, PAINTS, TUB, type Paint } from './dyes.ts';

export const HE = 'luka';
/** What he asks for a tub. He says it in words, which are in text.ts. */
export const PRICE = 110;
/** What it weighs with everything in it, kg. */
const MASS = 46;
/** So near somebody comes to you before he says something, metres. */
const NEAR = 24;
/** Seconds you have to have been standing there before anybody sells you anything. */
const LOOKS = 14;
/** When somebody is at the vats. */
const OPEN = between(7, 18.2);
/** Seconds after they have said what they want from you, before you may want something from them. */
const LATER = 60;

/** You stand on their green, and he has come over. */
export const met = (world: World): boolean => {
  const you = playerAt(world);
  const him = findPerson(world, HE);
  return (
    you?.place === TEASEL &&
    you.craft.read.landed &&
    !you.craft.wrecked &&
    him !== undefined &&
    Math.hypot(him.x - you.x, him.z - you.z) < NEAR
  );
};

/** What he has made this week. He does not offer anybody the colour they have. */
const onOffer = (world: World): Paint | undefined => {
  const you = playerAt(world);
  const top = you && world.get(you.entity, Coats)?.list.at(-1);
  const day = dayOf(world);
  const sold = (p: Paint): boolean =>
    // Over the olive of the works nobody would see green at all.
    p === 'green' ? top !== undefined && top.colour !== colourOf(p) : top?.colour !== colourOf(p);
  return PAINTS.map((_, i) => PAINTS[(day + i) % PAINTS.length]!).find(sold);
};

/** You have the money and a place for it, nothing else to do, and no other tub standing about. */
const sells = (world: World): boolean => {
  const { active, offer, slip } = world.state(Jobs);
  if (active || offer || slip || !OPEN(world) || world.state(Outfit).money < PRICE) return false;
  const you = playerAt(world);
  if (!you || you.craft.read.landedFor < LOOKS || !met(world) || !said('teasel.wants', LATER)(world))
    return false;
  const crates = world.get(you.entity, Hold)?.crates ?? [];
  const room = crates.length < (world.define(AIRFRAMES, you.craft.airframe).cabin?.slots.length ?? 0);
  const has = crates.some((c) => paintIn(c.kind) !== undefined);
  return room && !has && !tubIn(world, HOME) && !depot(world, TEASEL).some((c) => c.look === TUB);
};
/** Condition: he offers you this one. */
export const offers =
  (paint: Paint) =>
  (world: World): boolean =>
    sells(world) && onOffer(world) === paint;

/** You said yes. It stands beside the cart already. */
export const buys = (world: World, paint: Paint): void => {
  if (!idle(world) || world.state(Outfit).money < PRICE) return;
  book(world, -PRICE, 'paint.ledger');
  addCrate(world, TEASEL, {
    ...{ kind: kindOf(paint), look: TUB, mass: MASS, fragile: 0 },
    ...{ to: HOME, ready: true },
  });
};
