import type { Vec3 } from '#kernel/index.ts';
import type { Terrain } from '#world/terrain.ts';

/** Metres between two looks at the land on the way to a square, close by, and how much wider they get further out. */
const STEP = 36;
const WIDER = 1.16;
/** So far above the ground something stands up that one would draw: a roof, a tree. */
const STANDS = 7;

/** Whether the land leaves the view free from an eye to a spot. */
export const free = (land: Pick<Terrain, 'height'>, eye: Readonly<Vec3>, x: number, z: number): boolean => {
  const far = Math.hypot(x - eye.x, z - eye.z);
  const top = land.height(x, z) + STANDS;
  let step = STEP;
  for (let s = step; s < far - STEP; s += step *= WIDER) {
    const f = s / far;
    if (land.height(eye.x + (x - eye.x) * f, eye.z + (z - eye.z) * f) > eye.y + (top - eye.y) * f)
      return false;
  }
  return true;
};

/** Metres in which one sees the land well enough to draw it: a street from the pad, half the valley from above. */
export const reachFrom = (up: number): number => Math.min(1500, 260 + 7.5 * Math.max(0, up));
