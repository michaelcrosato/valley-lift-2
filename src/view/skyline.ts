import { DataTexture, LinearFilter, RepeatWrapping, RGFormat, UnsignedByteType, type Vector3 } from 'three';
import { TAU } from '#kernel/index.ts';
import { TREES, type Terrain } from '#world/terrain.ts';
import type { Uniforms } from './pass.ts';

/** Ways it looks, all round, and how many of them between two pictures. */
const WAYS = 64;
const AT_ONCE = 16;
/** How many metres away it looks at the land. Close by the ground itself is what one sees. */
const STOPS = [30, 48, 77, 123, 197, 315, 500, 810, 1290, 2070, 3300, 5300];
/** Metres that a wood stands above its ground. */
const WOOD = 17;
/** Metres in which clear air hides two thirds of what is behind it, as it looks from the ground. */
export const HAZE_FAR = 9000;
/** Seconds in which it follows, and how far the eye can jump before it has to begin anew. */
const EASE = 0.35;
const JUMP = 60;

/**
 * Hills and woods around the eye: how high they reach, whichever way one looks. The sky that puddles, paint and glass
 * mirror ends there. Without it a puddle in front of a wood shines like a window.
 */
export class Skyline {
  readonly #terrain: Pick<Terrain, 'height' | 'mask'>;
  readonly #bytes = new Uint8Array(WAYS * 2);
  readonly #picture = new DataTexture(this.#bytes, WAYS, 1, RGFormat, UnsignedByteType);
  readonly #height = new Float32Array(WAYS);
  readonly #haze = new Float32Array(WAYS);
  /** Where the eye was when it last looked. */
  #x = NaN;
  #z = NaN;
  #next = 0;

  /** Make it before anything else that copies the shared uniforms. */
  constructor(terrain: Pick<Terrain, 'height' | 'mask'>, uniforms: Uniforms) {
    this.#terrain = terrain;
    this.#picture.magFilter = this.#picture.minFilter = LinearFilter;
    this.#picture.wrapS = RepeatWrapping;
    Object.assign(uniforms, { uSkyline: { value: this.#picture } });
  }

  /** Call it before every picture. True if the eye is somewhere else altogether, so that everything is new. */
  look(eye: Vector3, dt: number): boolean {
    const jumped = !(Math.hypot(eye.x - this.#x, eye.z - this.#z) < JUMP);
    this.#x = eye.x;
    this.#z = eye.z;
    const soon = jumped ? 1 : 1 - Math.exp((-dt * (WAYS / AT_ONCE)) / EASE);
    for (let i = 0; i < (jumped ? WAYS : AT_ONCE); i++) this.#along((this.#next + i) % WAYS, eye, soon);
    this.#next = (this.#next + AT_ONCE) % WAYS;
    this.#picture.needsUpdate = true;
    return jumped;
  }

  #along(k: number, eye: Vector3, soon: number): void {
    const land = this.#terrain;
    const a = ((k + 0.5) / WAYS) * TAU;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    let [steepest, away] = [0, STOPS.at(-1)!];
    for (const s of STOPS) {
      const x = eye.x + dx * s;
      const z = eye.z + dz * s;
      const steep = (land.height(x, z) + WOOD * Math.min(1, 2 * land.mask(TREES, x, z)) - eye.y) / s;
      if (steep > steepest) [steepest, away] = [steep, s];
    }
    const sine = steepest / Math.hypot(1, steepest);
    this.#height[k]! += (sine - this.#height[k]!) * soon;
    this.#haze[k]! += (1 - Math.exp(-away / HAZE_FAR) - this.#haze[k]!) * soon;
    this.#bytes[k * 2] = Math.round(this.#height[k]! * 255);
    this.#bytes[k * 2 + 1] = Math.round(this.#haze[k]! * 255);
  }

  /** The sine of the angle up to it, that way. For tests. */
  reaches(heading: number): number {
    const way = ((Math.atan2(-Math.cos(heading), Math.sin(heading)) / TAU + 1) % 1) * WAYS - 0.5;
    return this.#height[(Math.round(way) + WAYS) % WAYS]!;
  }
}
