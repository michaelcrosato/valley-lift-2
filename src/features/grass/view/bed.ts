import {
  NearestFilter,
  RGBAIntegerFormat,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FRAME, LAND, NOISE } from '#view/glsl/common.ts';
import { PRESSES } from '#view/land.ts';
import { Pass } from '#view/pass.ts';
import type { Stage } from '#view/stage.ts';
import { BED } from './plants.glsl.ts';

/**
 * A square of cells around the eye and what grows in each. The graphics card works it out when the eye has moved on by a
 * block, and keeps it until the next time.
 */
export class Bed {
  /** Cells along a block, blocks along the bed, metres along a cell. */
  readonly per: number;
  readonly blocks: number;
  readonly cell: number;
  readonly uniforms: { uPlants: { value: Texture }; uBed: { value: Vector3 } };
  /** The first block, counted from the middle of the map. */
  x = NaN;
  z = NaN;
  #painted = -1;
  readonly #renderer: WebGLRenderer;
  readonly #land: Stage['land'];
  readonly #target: WebGLRenderTarget;
  readonly #pass: Pass;

  constructor(stage: Stage, reach: number, cell: number, per: number) {
    this.per = per;
    this.cell = cell;
    // One more than fit, because the eye is seldom in the middle of its block.
    this.blocks = Math.ceil((reach * 2) / (per * cell)) + 1;
    this.#renderer = stage.renderer;
    this.#land = stage.land;
    const n = this.per * this.blocks;
    this.#target = new WebGLRenderTarget(n, n, {
      format: RGBAIntegerFormat,
      type: UnsignedIntType,
      internalFormat: 'RGBA32UI',
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
      generateMipmaps: false,
    });
    this.uniforms = { uPlants: { value: this.#target.texture }, uBed: { value: new Vector3(0, 0, cell) } };
    const uniforms = { ...stage.uniforms, uBed: this.uniforms.uBed };
    this.#pass = new Pass('bed', FRAME + NOISE + LAND + BED, uniforms, { PRESSES });
  }

  /** Metres along a block. */
  get side(): number {
    return this.per * this.cell;
  }

  /** Lets it follow the eye. True if what grows in it is new. */
  follow(eye: Vector3): boolean {
    const x = Math.round(eye.x / this.side - this.blocks / 2);
    const z = Math.round(eye.z / this.side - this.blocks / 2);
    if (x === this.x && z === this.z && this.#painted === this.#land.painted) return false;
    this.x = x;
    this.z = z;
    this.#painted = this.#land.painted;
    this.uniforms.uBed.value.set(x * this.per, z * this.per, this.cell);
    this.#pass.draw(this.#renderer, this.#target);
    return true;
  }
}
