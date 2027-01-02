import type { World } from '#kernel/index.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';

/** Condition: on the far side of the bridge, seen from the camp, and at least so many metres from it. */
export const beyond =
  (metres: number) =>
  (world: World): boolean => {
    const you = playerAt(world);
    const bridge = world.content(LANDMARKS).get('six-arch');
    const town = world.content(PLACES).get('sorrel');
    if (!you || !bridge || !town) return false;
    const left = (p: { readonly x: number; readonly z: number }): number =>
      Math.hypot(town.x - p.x, town.z - p.z);
    return left(you) < left(bridge) && Math.hypot(bridge.x - you.x, bridge.z - you.z) > metres;
  };
