/**
 * Most of a far picture of a tree is empty, and the graphics card would work on all of it. This finds the smallest shape
 * with a level foot and a level top that still holds the whole tree, for each of the 64 views of each kind.
 *
 *   node assets/trees/outline.ts        after trees.py. `npm run assets -- trees` does both
 *
 * Writes assets/built/trees/outline.bin, a small picture for the shader: two rows of 64 points for each kind. The first
 * holds how far across the left and the right side are at the foot, then at the top. The second holds how high the foot
 * and the top are. 0 is the left or lower edge of the view, 255 the right or upper one.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const VIEWS = 8;
/** Less than this much leaf at a point is not worth drawing. */
const FAINT = 0.06;
const folder = join(import.meta.dirname, '../built/trees');

const kinds = Object.keys(JSON.parse(await readFile(join(folder, 'trees.json'), 'utf8')) as object);
const out = new Uint8Array(kinds.length * 2 * VIEWS * VIEWS * 4);
let share = 0;

for (const [k, kind] of kinds.entries()) {
  const { data, info } = await sharp(join(folder, `far-${kind}-shape.avif`))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const size = info.width / VIEWS;
  for (let view = 0; view < VIEWS * VIEWS; view++) {
    const x0 = (view % VIEWS) * size;
    const y0 = Math.floor(view / VIEWS) * size;
    /** The corners of what is there, one row of points at a time, with a point to spare all around. */
    const edge: { y: number; left: number; right: number }[] = [];
    let top = size;
    let foot = 0;
    for (let y = 0; y < size; y++) {
      let left = size;
      let right = 0;
      for (let x = 0; x < size; x++) {
        if (data[((y0 + y) * info.width + x0 + x) * info.channels + 2]! < FAINT * 255) continue;
        left = Math.min(left, x - 1);
        right = Math.max(right, x + 2);
      }
      if (right === 0) continue;
      left = Math.max(0, left);
      right = Math.min(size, right);
      top = Math.max(0, Math.min(top, y - 1));
      foot = Math.min(size, Math.max(foot, y + 2));
      edge.push({ y: Math.max(0, y - 1), left, right }, { y: Math.min(size, y + 2), left, right });
    }
    // Lean each side as far in as it goes. What counts is where it stands halfway up: that is the area.
    const middle = (top + foot) / 2;
    const reach = (foot - top) / 2;
    let best = { at: -Infinity, lean: 0 };
    let other = { at: Infinity, lean: 0 };
    for (let i = -200; i <= 200; i++) {
      const lean = i / 100;
      let left = Infinity;
      let right = -Infinity;
      for (const e of edge) {
        left = Math.min(left, e.left - lean * (e.y - middle));
        right = Math.max(right, e.right - lean * (e.y - middle));
      }
      const slack = Math.abs(lean) * reach;
      if (left > best.at && left - slack >= 0) best = { at: left, lean };
      if (right < other.at && right + slack <= size) other = { at: right, lean };
    }
    const low = (v: number): number => Math.max(0, Math.floor((v / size) * 255));
    const high = (v: number): number => Math.min(255, Math.ceil((v / size) * 255));
    const row = (k * 2 * VIEWS * VIEWS + view) * 4;
    out.set(
      [
        low(best.at + best.lean * reach),
        high(other.at + other.lean * reach),
        low(best.at - best.lean * reach),
        high(other.at - other.lean * reach),
      ],
      row,
    );
    out.set([low(size - foot), high(size - top)], row + VIEWS * VIEWS * 4);
    share += ((other.at - best.at) * (foot - top)) / size ** 2;
  }
}
await writeFile(join(folder, 'outline.bin'), out);
console.log(`trees: ${((share / kinds.length / VIEWS ** 2) * 100).toFixed(0)} % of a view is drawn`);
