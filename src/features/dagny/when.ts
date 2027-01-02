import type { GameEvents, World } from '#kernel/index.ts';
import { playerCraft, type CraftData } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt } from '#features/places/api.ts';
import { Talk } from '#features/talk/api.ts';

/** Something about the helicopter you fly, while it still flies. */
export const craft =
  (is: (c: CraftData, world: World) => boolean) =>
  (world: World): boolean => {
    const c = playerCraft(world)?.craft;
    return c?.wrecked === false && is(c, world);
  };
/** It came down out of the air, and did not just hop. */
export const flew = (_: World, e: GameEvents['flight:touchdown']): boolean => e.aloft >= 8;
export const atHome = (world: World): boolean => playerAt(world)?.place === HOME;

/** What she says once after every job, in one way or another. */
export const jobs = (world: World): number => world.state(Jobs).done.length;
export const notYet =
  (...ids: readonly string[]) =>
  (world: World): boolean =>
    ids.every((id) => world.state(Talk).told[id]?.about !== String(jobs(world)));
export const HOMES = ['dagny.home', 'dagny.home.rain', 'dagny.home.dark', 'dagny.home.fog'] as const;
export const FREE = ['dagny.free', 'dagny.free.rain', 'dagny.free.evening'] as const;
