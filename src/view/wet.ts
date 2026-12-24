import { DataTexture, LinearFilter, RGFormat, UnsignedByteType } from 'three';
import { WORLD_SIZE } from '#world/layout.ts';
import type { Uniforms } from './pass.ts';

/** How wet it is at a spot and how hard it rains there now, both 0 to 1. */
export interface Damp {
  wet: number;
  rain: number;
}

/** Spots along one side of the map. Showers have soft edges, so few are enough. */
const SIDE = 128;
/** Rows worked out for every picture. Going round takes a quarter of a second, in which no shower gets far. */
const ROWS = 8;

/**
 * How wet the land is, as a picture over the whole map. Whatever stands or grows on it looks up its own spot by `wetAt`
 * in the shaders, and gets darker and shinier with it.
 */
export class Wet {
  readonly #data = new Uint8Array(SIDE * SIDE * 2);
  readonly #picture: DataTexture;
  readonly #any = { value: 0 };
  #row = 0;
  /** Rows since one was last found wet. */
  #dry = SIDE;

  constructor(uniforms: Uniforms) {
    this.#picture = new DataTexture(this.#data, SIDE, SIDE, RGFormat, UnsignedByteType);
    this.#picture.magFilter = this.#picture.minFilter = LinearFilter;
    this.#picture.needsUpdate = true;
    Object.assign(uniforms, { uWet: { value: this.#picture }, uRained: this.#any } satisfies Uniforms);
  }

  /** Works out the next rows, or all of them. `at` says how it is at a spot. Leave it out while everything is dry. */
  work(at: ((out: Damp, x: number, z: number) => void) | undefined, all = false): void {
    if (!at && this.#any.value === 0) return;
    const spot: Damp = { wet: 0, rain: 0 };
    const step = WORLD_SIZE / SIDE;
    for (let k = all ? SIDE : ROWS; k > 0; k--) {
      const z = (this.#row + 0.5) * step - WORLD_SIZE / 2;
      let any = false;
      for (let i = 0; i < SIDE; i++) {
        at?.(spot, (i + 0.5) * step - WORLD_SIZE / 2, z);
        const o = (this.#row * SIDE + i) * 2;
        this.#data[o] = Math.round(spot.wet * 255);
        this.#data[o + 1] = Math.round(spot.rain * 255);
        any ||= spot.wet > 0.002;
      }
      this.#dry = any ? 0 : this.#dry + 1;
      this.#row = (this.#row + 1) % SIDE;
    }
    this.#any.value = this.#dry < SIDE ? 1 : 0;
    this.#picture.needsUpdate = true;
  }

  dispose(): void {
    this.#picture.dispose();
  }
}
