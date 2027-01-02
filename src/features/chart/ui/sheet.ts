import type { World } from '#kernel/index.ts';
import { Countryside } from '#features/countryside/api.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Telegraph } from '#features/telegraph/api.ts';
import { ROAD } from '#world/layout.ts';
import { SQUARES } from '../api.ts';
import { at, buildingsOf, drawPiece, PIECES, SHEET, wayOf, type Land } from './ink.ts';

/** How many of the squares one piece of the sheet is wide, and how many pixels it is. */
const MANY = SQUARES / PIECES;
const PIECE = SHEET / PIECES;

const landOf = (world: World): Land => {
  const places = [...world.content(PLACES).values()];
  return {
    terrain: world.use(Ground).terrain,
    ways: [ROAD, ...places.flatMap((p) => p.site.roads ?? [])].map(wayOf),
    farm: world.use(Countryside).farm,
    buildings: places.flatMap((p) => buildingsOf(p.site, p.solids ?? [])),
    poles: world.use(Telegraph).line.poles,
  };
};

const canvas = (size: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c.getContext('2d')!;
};

/**
 * The map without anything on it that changes: as much of the valley in pencil as has been seen. It is worked at a little
 * at a time, and only while somebody looks.
 */
export class Sheet {
  /** All that was ever drawn, seen or not, and what there is of it on the paper. */
  readonly #ink = canvas(SHEET);
  readonly #paper = canvas(SHEET);
  /** A pixel for every square, solid where it has been seen. Blown up it has soft edges. */
  readonly #mask = canvas(SQUARES);
  readonly #dot: ImageData;
  readonly #seen = new Uint32Array((SQUARES * SQUARES) / 32);
  readonly #inked = new Set<number>();
  readonly #todo = new Set<number>();
  #land: Land | undefined;

  constructor() {
    this.#dot = new ImageData(1, 1);
    this.#dot.data[3] = 255;
    this.#ink.lineCap = 'round';
    this.#ink.lineJoin = 'round';
  }

  get picture(): HTMLCanvasElement {
    return this.#paper.canvas;
  }

  /** A new game: nobody has seen anything. */
  clear(): void {
    this.#paper.clearRect(0, 0, SHEET, SHEET);
    this.#mask.clearRect(0, 0, SQUARES, SQUARES);
    this.#seen.fill(0);
    this.#todo.clear();
  }

  /** Takes up what has been seen since the last time. */
  take(seen: readonly number[]): void {
    seen.forEach((bits, k) => {
      let fresh = (bits & ~this.#seen[k]!) >>> 0;
      if (fresh === 0) return;
      this.#seen[k] = bits;
      const j = Math.floor(k / (SQUARES / 32));
      for (; fresh !== 0; fresh &= fresh - 1) {
        const i = (k % (SQUARES / 32)) * 32 + 31 - Math.clz32(fresh & -fresh);
        this.#mask.putImageData(this.#dot, i, j);
        // Its soft edge reaches into the squares around it.
        for (const [di, dj] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const)
          this.#want(Math.floor((i + di) / MANY), Math.floor((j + dj) / MANY));
      }
    });
  }

  #want(i: number, j: number): void {
    if (i >= 0 && j >= 0 && i < PIECES && j < PIECES) this.#todo.add(j * PIECES + i);
  }

  /** Draws for about so many milliseconds, first what is nearest to a spot. Whether anything came of it. */
  work(world: World, ms: number, x: number, z: number): boolean {
    if (this.#todo.size === 0) return false;
    const [ci, cj] = [at(x) / PIECE - 0.5, at(z) / PIECE - 0.5];
    const away = (k: number): number => Math.hypot((k % PIECES) - ci, Math.floor(k / PIECES) - cj);
    const next = [...this.#todo].sort((a, b) => away(a) - away(b));
    const until = performance.now() + ms;
    for (const k of next) {
      this.#piece(world, k % PIECES, Math.floor(k / PIECES));
      this.#todo.delete(k);
      if (performance.now() > until) break;
    }
    return true;
  }

  #piece(world: World, i: number, j: number): void {
    const k = j * PIECES + i;
    if (!this.#inked.has(k)) {
      this.#inked.add(k);
      drawPiece(this.#ink, (this.#land ??= landOf(world)), i, j);
      // A tree at the edge stands in the next piece too.
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++)
          if (this.#inked.has((j + dj) * PIECES + i + di)) this.#want(i + di, j + dj);
    }
    const g = this.#paper;
    g.save();
    g.beginPath();
    g.rect(i * PIECE, j * PIECE, PIECE, PIECE);
    g.clip();
    g.clearRect(i * PIECE, j * PIECE, PIECE, PIECE);
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.#mask.canvas, 0, 0, SHEET, SHEET);
    g.globalCompositeOperation = 'source-in';
    g.drawImage(this.#ink.canvas, 0, 0);
    g.restore();
  }
}
