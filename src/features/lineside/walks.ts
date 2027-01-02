import { wrapAngle, type World } from '#kernel/index.ts';
import { halt, WALK, walkTo, type PersonData, type Point } from '#features/people/api.ts';
import { Lineside, type LinesideData } from './api.ts';
import { vigour } from './steps.ts';

/** Somewhere to go to, and which way he looks once he is there. */
export type Spot = Point & { readonly heading?: number };

export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.2;

/** Sends him there, and says whether he is there. */
export const send = (world: World, p: PersonData, to: Spot, pace: number): boolean => {
  if (arrived(p, to)) {
    halt(p, to.heading ?? null);
    return true;
  }
  if (far(p.way.at(-1) ?? p, to) > 0.12) walkTo(world, p, to, pace * vigour(world, world.state(Lineside)));
  return false;
};

/** The same, for something that takes its time once he is there. */
export const ready = (world: World, s: LinesideData, p: PersonData, to: Spot, pace = WALK): boolean => {
  if (send(world, p, to, pace)) return true;
  s.since = world.time;
  return false;
};

/** He has turned round far enough. */
export const faces = ({ heading }: PersonData, to: number): boolean =>
  Math.abs(wrapAngle(to - heading)) < 0.06;
