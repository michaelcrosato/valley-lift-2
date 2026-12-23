/** What the art scripts have made, before anybody looks at it. */
import { globSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

it('gives every built file a name of its own, whatever folder it is in', () => {
  // On the owner's page they all lie side by side and keep their names from one update to the next. With two of the same
  // name one is renamed, and a browser that remembers the old one shows bark where there should be bread.
  const seen = new Map<string, string>();
  for (const file of globSync('assets/built/**/*.*', { cwd: root })) {
    const name = basename(file);
    expect(seen.get(name), `${file} has the name of another file`).toBeUndefined();
    seen.set(name, file);
  }
  expect(seen.size).toBeGreaterThan(60);
});

it('draws every distant tree whole, although it leaves out the empty part of its picture', async () => {
  // outline.bin is made from the pictures. Trees that were made anew without it would have their tips cut off.
  const trees = join(root, 'assets/built/trees');
  const outline = readFileSync(join(trees, 'outline.bin'));
  const kinds = Object.keys(JSON.parse(readFileSync(join(trees, 'trees.json'), 'utf8')) as object);
  expect(outline.length).toBe(kinds.length * 2 * 64 * 4);
  for (const [k, kind] of kinds.entries()) {
    const { data, info } = await sharp(join(trees, `far-${kind}-shape.avif`))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const size = info.width / 8;
    let all = 0;
    let lost = 0;
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * info.channels + 2]! < 30) continue;
        all++;
        const row = (k * 128 + Math.floor(y / size) * 8 + Math.floor(x / size)) * 4;
        const at = (i: number): number => outline[row + i]! / 255;
        const [foot, top] = [at(256), at(257)];
        const across = ((x % size) + 0.5) / size;
        const up = (1 - ((y % size) + 0.5) / size - foot) / (top - foot);
        const inside =
          up >= 0 &&
          up <= 1 &&
          across >= at(0) + (at(2) - at(0)) * up &&
          across <= at(1) + (at(3) - at(1)) * up;
        if (!inside) lost++;
      }
    expect(all, kind).toBeGreaterThan(10_000);
    expect(lost, `points of a ${kind} outside its outline`).toBe(0);
  }
});
