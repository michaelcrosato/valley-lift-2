import { defineService, type Vec3 } from '#kernel/index.ts';
import type { GroundKind, Terrain } from '#world/terrain.ts';

export interface TreeSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Metres tall, and how far its branches reach near the bottom. */
  readonly height: number;
  readonly crown: number;
  readonly trunk: number;
}

/** What is underfoot. */
export interface GroundService {
  readonly terrain: Terrain;
  /** Height of the earth, even under water. */
  height(x: number, z: number): number;
  normal(out: Vec3, x: number, z: number): Vec3;
  /** Height of the river's surface, or undefined where it is dry. */
  water(x: number, z: number): number | undefined;
  /** Height of whatever you would land on: earth or water. */
  top(x: number, z: number): number;
  kind(x: number, z: number): GroundKind;
  /** Trees whose trunks are within `reach` metres. */
  trees(x: number, z: number, reach: number): readonly TreeSpot[];
}
export const Ground = defineService<GroundService>('ground');
