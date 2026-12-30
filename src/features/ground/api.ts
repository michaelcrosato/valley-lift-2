import { defineRegistry, defineService, type Vec3, type World } from '#kernel/index.ts';
import type { GroundKind, Terrain } from '#world/terrain.ts';
import { Physics, type ColliderDesc, type Rapier, type SolidKind } from '#features/physics/api.ts';

export interface TreeSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Metres tall, and how far its branches reach near the bottom. */
  readonly height: number;
  readonly crown: number;
  readonly trunk: number;
}

/**
 * What is underfoot. Whoever says how high they are, `from`, may be over one of the `FLOORS`, and then it is about that. Up
 * there is no river, and no earth.
 */
export interface GroundService {
  readonly terrain: Terrain;
  /** The floor in the air that somebody at this height is on or over. Undefined where that is the earth. */
  floor(x: number, z: number, from: number): Floor | undefined;
  /** Height of the earth, even under water. */
  height(x: number, z: number, from?: number): number;
  normal(out: Vec3, x: number, z: number, from?: number): Vec3;
  /** Height of the river's surface, or undefined where it is dry. */
  water(x: number, z: number, from?: number): number | undefined;
  /** Height of whatever you would land on: earth or water. */
  top(x: number, z: number, from?: number): number;
  kind(x: number, z: number, from?: number): GroundKind;
  /** What a foot or a skid meets there: the same, or what has been laid on top of it. */
  tread(x: number, z: number, from?: number): Tread;
  /** Trees whose trunks are within `reach` metres. */
  trees(x: number, z: number, reach: number): readonly TreeSpot[];
}
export const Ground = defineService<GroundService>('ground');

/** Whether somebody has room to stand at a spot of this height: level for a step around it, and nothing fixed there. */
export const footing = (world: World, { x, y, z }: Readonly<Vec3>, room = 0.4): boolean => {
  const ground = world.use(Ground);
  const level = (i: number, k: number): boolean =>
    Math.abs(ground.height(x + i * room, z + k * room, y + 1) - y) < 0.4;
  if (!level(0, 0) || !level(1, 0) || !level(-1, 0) || !level(0, 1) || !level(0, -1)) return false;
  return world.use(Physics).clear({ x, y: y + 0.75, z }, room);
};

/** Something flat and level in the air that one can stand on and land on: what is left of a bridge. */
export interface Floor {
  /** Its middle, how high its top is, and the heading of its long side. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly wide: number;
  readonly long: number;
  /** What lies on it, for the dust. */
  readonly kind: GroundKind;
}
/** It only says where one can stand. What one bumps into from the side or from below has to be solid by itself. */
export const FLOORS = defineRegistry<readonly Floor[]>('ground.floors');

/**
 * Something thin that people have laid on the earth. It is as high as the earth and as good to land on, and only what steps
 * on it can tell.
 */
export interface Laid extends Pick<Floor, 'x' | 'z' | 'heading' | 'wide' | 'long'> {
  readonly of: 'steel';
}
export const LAID = defineRegistry<readonly Laid[]>('ground.laid');
export type Tread = GroundKind | Laid['of'];

/** Something that stands on the land and can be flown into. */
export interface Standing {
  /** Its own name, the same every time. */
  readonly key: string;
  readonly kind: SolidKind;
  readonly shapes: (r: Rapier) => readonly ColliderDesc[];
}

/**
 * Things there are too many of to keep solid all the time: trees, walls, barns. Each entry says what stands near a spot,
 * and that is solid while something moves there. Asked five times a second, so look only around the spot.
 */
export const STANDING =
  defineRegistry<(world: World, x: number, z: number) => Iterable<Standing>>('ground.standing');
