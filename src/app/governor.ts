import type { WebGLRenderer } from 'three';
import type { Quality } from '#view/quality.ts';

/** Milliseconds of graphics work to aim for. Leaves room for the rest of a 60 Hz frame. */
const TARGET = 12.5;
const LOWEST = 0.55;

interface Timer {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/** What to start with on a machine nobody has set up. Wrong guesses are put right by the governor or in Options. */
export const guessQuality = (driver: string): Quality['id'] => {
  if (/swiftshader|llvmpipe|software|basic render/i.test(driver)) return 'low';
  const phone = matchMedia('(pointer: coarse)').matches;
  if (phone)
    return /apple gpu|adreno \(tm\) [78]|mali-g[67]1[05]|immortalis/i.test(driver) ? 'medium' : 'low';
  if (/intel(?!.*arc)|uhd|iris/i.test(driver)) return 'medium';
  return 'high';
};

/**
 * Keeps the frame rate up by drawing fewer pixels when frames take too long, and more again when there is room. It
 * measures the graphics card where the browser allows, and the time between frames where it does not.
 */
export class Governor {
  /** Smoothed milliseconds: between frames, and on the graphics card if that is known. */
  frame = 16;
  gpu: number | undefined;

  readonly #gl: WebGL2RenderingContext;
  readonly #timer: Timer | null;
  readonly #waiting: WebGLQuery[] = [];
  readonly #spare: WebGLQuery[] = [];
  #open: WebGLQuery | undefined;
  #settled = 0;
  #calm = 0;
  /** A size that turned out too slow is not tried again for a while. */
  #ceiling = 1;
  #retry = 0;

  constructor(renderer: WebGLRenderer) {
    this.#gl = renderer.getContext() as WebGL2RenderingContext;
    this.#timer = this.#gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
  }

  /** Call right before and right after drawing. */
  begin(): void {
    if (!this.#timer || this.#waiting.length > 4) return;
    this.#open = this.#spare.pop() ?? this.#gl.createQuery();
    this.#gl.beginQuery(this.#timer.TIME_ELAPSED_EXT, this.#open);
  }
  end(): void {
    if (!this.#timer || !this.#open) return;
    this.#gl.endQuery(this.#timer.TIME_ELAPSED_EXT);
    this.#waiting.push(this.#open);
    this.#open = undefined;
  }

  /** Takes the time since the last frame and says how much of full size to draw at. */
  update(ms: number, scale: number): number {
    const gl = this.#gl;
    const dt = Math.min(ms, 250);
    this.frame += (dt - this.frame) * 0.08;
    while (this.#timer && this.#waiting.length > 0) {
      const q = this.#waiting[0]!;
      if (!(gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) as boolean)) break;
      this.#waiting.shift();
      this.#spare.push(q);
      if (gl.getParameter(this.#timer.GPU_DISJOINT_EXT) as boolean) continue;
      const took = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
      this.gpu = this.gpu === undefined ? took : this.gpu + (took - this.gpu) * 0.08;
    }
    this.#settled += dt;
    this.#retry += dt;
    if (this.#settled < 900) return scale;
    if (this.#retry > 45_000) {
      this.#ceiling = 1;
      this.#retry = 0;
    }

    const slow = this.gpu !== undefined && this.gpu > 0.2 ? this.gpu > TARGET * 1.12 : this.frame > 19.5;
    if (slow && scale > LOWEST) {
      this.#ceiling = scale;
      this.#retry = this.#settled = this.#calm = 0;
      const over = this.gpu !== undefined && this.gpu > 0.2 ? this.gpu / TARGET : this.frame / 16.7;
      return Math.max(LOWEST, scale * Math.max(0.8, Math.min(0.94, 1 / Math.sqrt(over))));
    }
    const room = this.gpu !== undefined && this.gpu > 0.2 ? this.gpu < TARGET * 0.78 : this.frame < 17.4;
    this.#calm = room ? this.#calm + dt : 0;
    if (this.#calm > 4000 && scale < 1) {
      this.#calm = this.#settled = 0;
      const next = Math.min(1, scale * 1.07);
      return next < this.#ceiling * 0.99 || this.#ceiling === 1 ? next : scale;
    }
    return scale;
  }
}
