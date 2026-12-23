import { defineRegistry, type Entity, type World } from '#kernel/index.ts';

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/**
 * What there is to see around a helicopter that stands: somebody at work on it, a crate on its way. Each entry looks for
 * one thing and says where it is, or nothing. The camera goes round to the side of the first that has something.
 */
export const SIGHTS = defineRegistry<(world: World, craft: Entity) => Spot | undefined>('camera.sights');
