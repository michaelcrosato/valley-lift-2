import type { Entity, World } from '#kernel/index.ts';
import {
  findPerson,
  sendHome,
  walkTo,
  wayTo,
  WALK,
  letGo,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { far, MEADOW, SMALL, TRACK } from './water.ts';

/** Two brothers, one river. */

/** Who has asked them. */
export const BY = 'ferry';
export const [OLEG, LUKA] = ['oleg', 'luka'] as const;
/** Who belongs on which bank. */
export const LIVES = { sorrel: OLEG, teasel: LUKA } as const;

export const arrived = (p: PersonData, at: Point): boolean =>
  !p.deck && p.way.length === 0 && far(p, at) < 0.2;
export const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);
export const send = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace: number = WALK,
): void => {
  if (far(p.way.at(-1) ?? p, to) > 0.12) walkTo(world, p, to, pace);
};

/** From this far off nobody sees where somebody comes from. */
const UNSEEN = 420;
export const unseen = (world: World, ...at: readonly Point[]): boolean => {
  const you = playerAt(world);
  return you === undefined || at.every((p) => far(you, p) > UNSEEN);
};

/** Puts somebody there, if nobody sees it. */
export const appear = (world: World, p: PersonData, at: Point & { readonly heading: number }): boolean => {
  if (p.aboard || !unseen(world, p, at)) return false;
  const { x, z, heading } = at;
  Object.assign(p, {
    x,
    z,
    y: null,
    heading,
    x0: x,
    z0: z,
    face: heading,
    way: [],
    works: null,
    order: null,
  });
  delete p.deck;
  return true;
};
/** Down to the river: on foot, or in no time if nobody looks. Sorrel has a track, and Teasel has a forest. */
export const comeDown = (world: World, p: PersonData, at: Point & { readonly heading: number }): boolean => {
  if (arrived(p, at)) return true;
  if (p.deck || p.aboard) return false;
  if (far(p, at) < 40) send(world, p, at);
  else if (!appear(world, p, at) && far(p.way.at(-1) ?? p, at) > 0.12) {
    if (p.who === OLEG) {
      walkTo(world, p, TRACK[0]!, WALK);
      p.way.push(...TRACK.slice(1), { x: at.x, z: at.z });
      p.face = at.heading;
    } else if (far(p, MEADOW) < 2 || steps(world, p, MEADOW)) walkTo(world, p, at, WALK);
  }
  return false;
};
/** Puts somebody at the edge of the forest, where nobody makes him out, or sends him there. */
const steps = (world: World, p: PersonData, at: Point): boolean => {
  const you = playerAt(world);
  if (!you || (unseen(world, p) && far(you, at) > SMALL)) {
    Object.assign(p, { ...at, y: null, x0: at.x, z0: at.z, way: [], works: null, order: null });
    return true;
  }
  send(world, p, at);
  return false;
};
/** And home again. True once he is nobody's business any more. */
export const goBack = (world: World, who: string): boolean => {
  const p = findPerson(world, who);
  if (p?.busy !== BY) return true;
  const you = playerAt(world);
  const top = who === OLEG ? TRACK[0]! : MEADOW;
  if (unseen(world, p) || (who === LUKA && far(p, top) < 2 && (!you || far(you, p) > SMALL))) {
    p.holds = null;
    sendHome(world, p);
    return true;
  }
  if (p.deck) return false;
  if (who === OLEG && far(p, top) < 1.5) {
    letGo(world, who, BY);
    return true;
  }
  if (who === LUKA) send(world, p, top);
  else if (p.way.length === 0) {
    p.way = [...wayTo(world, p, TRACK.at(-1)!), ...TRACK.slice(0, -1).reverse()];
    p.pace = WALK;
    p.face = null;
  }
  return false;
};

/** Somebody is on her, or on his way over her side. */
export const isOn = (p: PersonData | undefined, hull: Entity): boolean => p?.deck?.on === hull;
