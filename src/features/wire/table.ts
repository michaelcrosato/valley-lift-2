import { quatToHeading, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { HOME } from '#features/outfit/api.ts';
import { engage, findPerson, halt, WALK, type Point } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { TABLE, Wire, type Top } from './api.ts';
import { drumOf, far, seenFrom, UNSEEN } from './drum.ts';
import { arrived, BY, send } from './people.ts';

/** Under the awning, beside the way into the tent: where the top of the table lies while there is nothing under it. */
const AWNING = { x: -13.1, z: -5.25, turn: 3 } as const;
/** From the middle of it to whoever picks it up by one end, and how high its edge is there. Metres. */
const ENDS = {
  drum: { away: 1, high: 1.24 },
  awning: { away: 0.95, high: 0.2 },
  crates: { away: 0.95, high: 0.74 },
} as const;
/** Seconds to pick it up or to put it down, and when in that time it changes hands. */
const BENDS = { long: 1.3, at: 0.75 } as const;
/** Three boards, two more across them, and lunch. */
const BOARD = { kind: 'board', mass: 7, fragile: 0, condition: 1 } as const;

type Spot = Point & { readonly heading: number };

/** Where it lies when that is not on the drum. */
export const topAt = (world: World): Spot | undefined => {
  const { on } = world.state(Wire).top;
  if (on !== 'awning' && on !== 'crates') return undefined;
  return standAt(world.define(PLACES, HOME), on === 'awning' ? AWNING : TABLE);
};

/** Where somebody stands who is after it: at one end of it, and that is the nearer one unless it lies under the awning. */
const besideTop = (world: World, on: keyof typeof ENDS, from: Point): Spot => {
  const d = drumOf(world);
  const lies =
    on === 'drum' && d
      ? { x: d.body.p.x, z: d.body.p.z, heading: quatToHeading(d.body.q) }
      : standAt(world.define(PLACES, HOME), on === 'crates' ? TABLE : AWNING);
  const back = { ...fromSite(lies, 0, ENDS[on].away), heading: lies.heading };
  const front = { ...fromSite(lies, 0, -ENDS[on].away), heading: lies.heading + Math.PI };
  // At the other end of the awning is the radio.
  return on !== 'awning' && far(front, from) < far(back, from) ? front : back;
};

/** It has been picked up or put down. */
const put = (world: World, on: Top): void => {
  world.state(Wire).top.on = on;
  const p = findPerson(world, 'dagny');
  if (p) p.holds = on === 'arms' ? { ...BOARD } : null;
};

/**
 * Nobody flies a drum with soup on it. Dagny takes the top off her table before, and puts it back if nothing came of it.
 * Says whether it is where it should be. Until it is, she has no time for anything else.
 */
export const moveTop = (world: World, to: 'drum' | 'awning'): boolean => {
  const { top } = world.state(Wire);
  if ((top.on === 'crates' && !top.spare) || (top.on === to && !top.bends)) return true;
  if (seenFrom(world, world.define(PLACES, HOME)) > UNSEEN) {
    top.bends = null;
    put(world, to);
    return true;
  }
  const p = engage(world, 'dagny', BY);
  if (!p) return false;
  if (top.bends) {
    const { since, then } = top.bends;
    if (world.time - since > BENDS.at && top.on !== then) put(world, then);
    if (world.time - since < BENDS.long) return false;
    p.works = null;
    top.bends = null;
    return false;
  }
  const on = top.on === 'arms' ? to : top.on;
  const at = besideTop(world, on, p);
  if (!arrived(p, at)) {
    send(world, p, at, WALK * 1.15);
    return false;
  }
  halt(p, at.heading);
  top.bends = { since: world.time, then: top.on === 'arms' ? to : 'arms' };
  p.works = { does: 'drape', high: ENDS[on].high, until: world.time + BENDS.long };
  return false;
};
