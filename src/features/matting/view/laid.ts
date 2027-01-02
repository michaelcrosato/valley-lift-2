import type { BufferAttribute, BufferGeometry } from 'three';
import type { Sheet } from '../sheets.ts';

type Numbers = Pick<BufferAttribute, 'count' | 'getX' | 'getY' | 'getZ'>;

/** The corners of a sheet in the model of the camp: five along either side, from left to right, the front ones first. */
export const cornersOf = (sheet: Sheet, at: Numbers): number[] | undefined => {
  const [left, right] = [sheet.x[0]!, sheet.x[1]!];
  const found = new Array<number>(10).fill(-1);
  for (let i = 0; i < at.count; i++) {
    if (Math.abs(at.getY(i) - sheet.y) > 0.003) continue;
    const row = sheet.z.findIndex((z) => Math.abs(at.getZ(i) - z) < 0.0015);
    if (row < 0) continue;
    const k = ((at.getX(i) - left) / (right - left)) * 4;
    const n = Math.round(k);
    if (n >= 0 && n <= 4 && Math.abs(k - n) < 0.002) found[row * 5 + n] = i;
  }
  return found.includes(-1) ? undefined : found;
};

/** Takes sheets of the pad out of the model, and lays them back where they were. */
export class Laid {
  readonly #at: BufferAttribute;
  readonly #corners: (sheet: number) => readonly number[] | undefined;
  readonly #gone = new Map<number, number[]>();

  constructor(camp: BufferGeometry, corners: (sheet: number) => readonly number[] | undefined) {
    this.#at = camp.getAttribute('position') as BufferAttribute;
    this.#corners = corners;
  }

  /** Only these are out of their place now. */
  without(sheets: ReadonlySet<number>): void {
    const at = this.#at;
    const before = at.updateRanges.length;
    const put = (i: number, y: number): void => {
      at.setY(i, y);
      at.addUpdateRange(i * at.itemSize, at.itemSize);
    };
    for (const [sheet, heights] of this.#gone) {
      if (sheets.has(sheet)) continue;
      this.#corners(sheet)!.forEach((i, k) => {
        put(i, heights[k]!);
      });
      this.#gone.delete(sheet);
    }
    for (const sheet of sheets) {
      const corners = this.#corners(sheet);
      if (!corners || this.#gone.has(sheet)) continue;
      this.#gone.set(
        sheet,
        corners.map((i) => at.getY(i)),
      );
      // Under the earth, where nobody sees it.
      for (const i of corners) put(i, -0.4);
    }
    if (at.updateRanges.length > before) at.needsUpdate = true;
  }
}
