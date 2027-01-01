import { hash2, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { reached } from '#features/casper/api.ts';
import { HOUR, hourOf } from '#features/clock/api.ts';
import { onNet } from '#features/net/api.ts';
import { TOWN } from '#features/oil/api.ts';
import { asleep, findPerson, type Errand, type PersonData, type Point } from '#features/people/api.ts';
import { PLACES, playerAt, standAt } from '#features/places/api.ts';
import { burning, HELPER, Lamps, lighted, STREET, type LampsData } from './api.ts';
import { FLAME, isAt, lampAt, toward } from './posts.ts';

/**
 * What the light is for. While the lamps burn, people stand by the well of an evening and talk, and somebody counts the
 * lamps. Without oil they all sit in the one kitchen where there is some.
 */

/**
 * In the light between the well and two of the lamps, in the axes of Sorrel: round which spot they stand, and who where. They
 * leave the side open from which one watches them, so that nobody stands there with their back to the picture.
 */
const MIDDLE = { x: 9.5, z: 31 } as const;
const SEEN = { x: 10.5, z: 26.5 } as const;
interface Guest {
  readonly x: number;
  readonly z: number;
  /** From which hour to which. */
  readonly out: readonly [from: number, to: number];
  /** How much of the talking they do. */
  readonly talks: number;
}
const CIRCLE: Readonly<Record<string, Guest>> = {
  hedda: { x: 8.6, z: 31.7, out: [18.1, 20.2], talks: 4 },
  casper: { x: 10, z: 32, out: [17.9, 20.25], talks: 3 },
  yara: { x: 10.65, z: 30.9, out: [18.25, 20.1], talks: 2.5 },
  oleg: { x: 8.5, z: 30.4, out: [18.15, 20], talks: 0.8 },
};
/** Seconds for what one of them has to say, and how often nobody has anything to say for so long. */
const TURN = 3.9;
const PAUSES = 0.2;

/**
 * At which hour she begins to count, seconds for each of them, the way there included, how far before it she stops, and how
 * many of those seconds she points up at it and says its number.
 */
const COUNTS = { from: 18.5, each: 15, off: 1.5, points: 2.6 } as const;

/** The kitchen, and when they are in it. She has to be back at the radio by eight, to wish everybody good night. */
const KITCHEN = 'hedda-in';
const COOKS = [18, 20.1] as const;
const LEAVES: Readonly<Record<string, number>> = { [HELPER]: 19.75 };

/** Seconds after which a helicopter that has landed is nothing new any more. */
const OLD = 15;

export const middleAt = (world: World): Point => fromSite(world.define(PLACES, TOWN), MIDDLE.x, MIDDLE.z);
/** And from where one sees all of them, with the well and the tower behind. */
export const seenAt = (world: World): Point => fromSite(world.define(PLACES, TOWN), SEEN.x, SEEN.z);

const placeIn = (world: World, guest: Guest): Errand => {
  const at = fromSite(world.define(PLACES, TOWN), guest.x, guest.z);
  return { ...at, heading: toward(at, middleAt(world)) };
};
/** Nobody comes flying. Whoever does is met. */
const calm = (world: World): boolean => {
  const you = playerAt(world);
  return !you || you.craft.read.landedFor > OLD;
};

/** Before which lamp she is now, or on her way to, and how much of her time for that is left, seconds. */
const counting = (world: World): { readonly lamp: number; readonly left: number } | undefined => {
  const t = (hourOf(world) - COUNTS.from) * HOUR;
  const lamp = Math.floor(t / COUNTS.each);
  return lamp >= 0 && lamp < STREET ? { lamp, left: (lamp + 1) * COUNTS.each - t } : undefined;
};
const looksUp = (world: World, lamp: number): Errand => {
  const at = lampAt(world, lamp);
  const heading = toward(middleAt(world), at);
  return { x: at.x - COUNTS.off * Math.sin(heading), z: at.z + COUNTS.off * Math.cos(heading), heading };
};

/** Where somebody spends the evening. A helicopter that is there already does not call them away from it. */
export const evening = (world: World, p: PersonData): Errand | undefined => {
  const at = spends(world, p);
  return at && { ...at, ...(calm(world) && { stays: true }) };
};
const spends = (world: World, p: PersonData): Errand | undefined => {
  const guest = CIRCLE[p.who];
  const counts = p.who === HELPER;
  if (!guest && !counts) return undefined;
  const hour = hourOf(world);
  if (burning(world) === STREET) {
    const count = counts ? counting(world) : undefined;
    if (count) return looksUp(world, count.lamp);
    return guest && hour > guest.out[0] && hour < guest.out[1] ? placeIn(world, guest) : undefined;
  }
  if (lighted(world) || !reached('home')(world) || !onNet(TOWN)(world)) return undefined;
  if (hour < COOKS[0] || hour > (LEAVES[p.who] ?? COOKS[1])) return undefined;
  const place = world.define(PLACES, TOWN);
  return standAt(place, place.spots![KITCHEN]!);
};

/** Where those are who have no light of their own, and how many are there by now. */
export const kitchenAt = (world: World): Point => {
  const place = world.define(PLACES, TOWN);
  return fromSite(place.site, place.spots![KITCHEN]!.door!.x, place.spots![KITCHEN]!.door!.z);
};
export const inKitchen = (world: World): number => {
  const place = world.define(PLACES, TOWN);
  const there = standAt(place, place.spots![KITCHEN]!);
  return [...Object.keys(CIRCLE), HELPER].filter((who) => {
    const p = findPerson(world, who);
    return p !== undefined && isAt(p, there) && !asleep(world, who);
  }).length;
};

/** She has got to one of them: points up at it, and says its number. */
const count = (world: World, s: LampsData): void => {
  const she = findPerson(world, HELPER);
  if (she?.busy !== null) return;
  const now = burning(world) === STREET ? counting(world) : undefined;
  const points = now !== undefined && now.left < COUNTS.points && isAt(she, looksUp(world, now.lamp));
  const size = she.size ?? 1;
  if (points && !she.hand) she.chats = world.time + COUNTS.points;
  she.hand = points ? { x: 0, y: FLAME.post / size, z: -COUNTS.off / size } : null;
  if (!points || now.lamp < STREET - 1 || s.counted === s.evening) return;
  s.counted = s.evening;
  world.emit('lamps:counted', { count: STREET, evenings: s.evenings });
};

/** Twice a second: one of those by the well talks, and the others look at them. */
export const inSquare = (world: World): void => {
  const s = world.state(Lamps);
  count(world, s);
  const lit = burning(world) === STREET;
  const there = lit
    ? Object.entries(CIRCLE).flatMap(([who, guest]) => {
        const p = findPerson(world, who);
        return p?.busy === null && isAt(p, placeIn(world, guest)) ? [{ p, talks: guest.talks }] : [];
      })
    : [];
  for (const who of s.circle) {
    const p = findPerson(world, who);
    if (p && !there.some((q) => q.p === p)) p.looks = null;
  }
  s.circle = there.map(({ p }) => p.who);

  if (there.length < 2) return;
  const turn = Math.floor(world.time / TURN);
  const luck = (k: number): number => hash2(turn, k, 677);
  let left = luck(0) * there.reduce((sum, { talks }) => sum + talks, 0);
  const who = (there.find(({ talks }) => (left -= talks) <= 0) ?? there[0]!).p;
  const others = there.flatMap(({ p }) => (p === who ? [] : [p]));
  who.looks = others[Math.floor(luck(1) * others.length)]!.who;
  for (const p of others) p.looks = who.who;
  if (luck(2) > PAUSES && world.time - turn * TURN < 0.6)
    who.chats = world.time + TURN * (0.5 + 0.35 * luck(3));
};
