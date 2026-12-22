/** Turns pictures from Blender into the files the game loads. Usage: node assets/pack.ts <folder> <folder in assets/built> */
import { mkdir, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const from = process.argv[2]!;
const to = join(import.meta.dirname, 'built', process.argv[3]!);
await mkdir(to, { recursive: true });
const sizes = await Promise.all(
  (await readdir(from))
    .filter((f) => f.endsWith('.png'))
    .map(async (file) => {
      const out = join(to, file.replace('.png', '.avif'));
      // Full colour resolution: slopes are not colours, and halving them shows as smears.
      await sharp(join(from, file))
        .avif({ quality: file.includes('shape') ? 66 : 60, chromaSubsampling: '4:4:4', effort: 4 })
        .toFile(out);
      return (await stat(out)).size;
    }),
);
console.log(`${from}: ${sizes.length} pictures, ${(sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB`);
