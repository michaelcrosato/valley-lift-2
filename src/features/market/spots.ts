import { onRoad, ROAD } from '#features/narrows/api.ts';

/** Somewhere to stand, and which way one looks there. */
export interface Post {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

/**
 * Where you land on the bridge: on the road beyond the barrier, on Ylva's side, with your nose towards the gap. There is
 * room between the parapets, and little else.
 */
const MARK = -75.5;
export const mark = { ...onRoad(0, MARK, 180), y: ROAD } as const;
/** How far from it still counts, metres. */
export const ROOM = 4;
/** Where she waits with the box: behind the barrier, out of the wind. */
export const waitsAt: Post = onRoad(2.5, -56.3);
