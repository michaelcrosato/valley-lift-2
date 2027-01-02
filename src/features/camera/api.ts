import { defineRegistry, type Entity, type Vec3, type World } from '#kernel/index.ts';

export interface Spot {
  readonly x: number;
  readonly z: number;
  /** How much higher it is than the ground there: somebody has climbed on something. */
  readonly up?: number;
  /** Small, and worth walking up to: the camera goes and stands here, and looks at it from close by. */
  readonly from?: Readonly<{ x: number; z: number }>;
  /** Seldom to be seen and soon over, so it goes before whatever else is there. */
  readonly rare?: true;
  /** Only something to look at while there is nothing else to see. */
  readonly idle?: true;
}

/**
 * What there is to see around a helicopter that stands: somebody at work on it, a crate on its way. Each entry looks for
 * one thing and says where it is, or nothing. The camera goes round to the side of the first that has something `rare`, or
 * else of the first that has anything, and only looks at what is `idle` if none has.
 */
export const SIGHTS = defineRegistry<(world: World, craft: Entity) => Spot | undefined>('camera.sights');

/** Where somebody stands under a helicopter that hovers, and on which side of it one sees them best: −1 left, 1 right. */
export interface Below extends Readonly<Vec3> {
  readonly side: -1 | 1;
}

/**
 * Somebody right below reaches up to it. From behind and above they are hidden by the machine, so the camera comes down
 * and round to one side, and looks in under the belly.
 */
export const BENEATH = defineRegistry<(world: World, craft: Entity) => Below | undefined>('camera.beneath');

/** A picture somebody has composed: from where, of what, and with how wide a lens, in degrees from top to bottom. */
export interface Shot {
  readonly at: Readonly<Vec3>;
  readonly to: Readonly<Vec3>;
  readonly lens: number;
}

/**
 * Moments that are watched from somewhere else than behind the helicopter, because nobody flies. While an entry has a
 * shot, that is what is seen. It cuts there and back, so hide the cuts.
 */
export const SHOTS = defineRegistry<(world: World) => Shot | undefined>('camera.shots');
