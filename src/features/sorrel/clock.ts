import type { World } from '#kernel/index.ts';
import { finished } from '#features/jobs/api.ts';

/** It stopped at ten to eight, four years ago. */
const STOPPED = 7 + 50 / 60;
/** What time it is when the game begins: late afternoon, by the light. */
const START = 16 + 25 / 60;

/** Emil borrows the tools that come with the pump, and the tower clock goes again. */
export const mended = finished('sorrel.pump');

/** Hours since midnight, by the tower clock. */
export const clockTime = (world: World): number =>
  mended(world) ? (START + world.time / 3600) % 24 : STOPPED;

/** How far round the hands are, in radians from twelve. */
export const clockTurns = (world: World): { readonly hour: number; readonly minute: number } => {
  const t = clockTime(world);
  return { hour: ((t % 12) / 12) * Math.PI * 2, minute: (t % 1) * Math.PI * 2 };
};
