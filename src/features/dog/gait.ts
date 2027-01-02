import { lerp, smoothstep } from '#kernel/index.ts';

/** Metres from one step of a foot to its next, at so many metres a second. */
export const strideOf = (speed: number): number =>
  lerp(lerp(0.4, 0.72, smoothstep(0.2, 1.1, speed)), 2.1, smoothstep(1.2, 6.5, speed));
