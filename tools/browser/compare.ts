/**
 * Puts pictures of before and after side by side, and says how much each changed.
 *
 *   npm run browser:compare -- out/before out/after              every picture that is in both folders
 *   options: --only camp,river   --out out/compare
 *            --part 0.4,0.3,0.25   only this part, enlarged: where its left upper corner is and how wide it is, as shares
 *            --width 900           of each picture on the sheet
 *
 * Each sheet has before on the left, after on the right, and under them what is different, eight times as strong: grey is
 * the same, bright is brighter than before.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { folder } from './lib.ts';

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: 'string', default: '' },
    out: { type: 'string', default: 'out/compare' },
    part: { type: 'string', default: '0,0,1' },
    width: { type: 'string', default: '900' },
  },
});
const [before = 'out/before', after = 'out/after'] = positionals;
const only = o.only.split(',').filter(Boolean);
const [left = 0, top = 0, share = 1] = o.part.split(',').map(Number);
const out = await folder(o.out);
const there = new Set(readdirSync(after));

for (const file of readdirSync(before)) {
  if (!/\.(jpg|png)$/.test(file) || !there.has(file)) continue;
  if (only.length > 0 && !only.some((n) => file.startsWith(`${n}.`))) continue;
  const read = async (from: string): Promise<{ data: Buffer; w: number; h: number }> => {
    const all = sharp(join(from, file));
    const { width, height } = await all.metadata();
    const w = Number(o.width);
    const { data, info } = await all
      .extract({
        left: Math.round(left * width),
        top: Math.round(top * height),
        width: Math.round(share * width),
        height: Math.round(share * height),
      })
      .resize(w, null, { kernel: share < 1 ? 'nearest' : 'lanczos3' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, w, h: info.height };
  };
  const [a, b] = await Promise.all([read(before), read(after)]);
  const change = Buffer.alloc(a.data.length);
  let sum = 0;
  let light = 0;
  for (let i = 0; i < change.length; i++) {
    const d = b.data[i]! - a.data[i]!;
    sum += Math.abs(d);
    light += d;
    change[i] = Math.max(0, Math.min(255, 128 + d * 8));
  }
  const raw = { width: a.w, height: a.h, channels: 3 } as const;
  const to = join(out, file.replace(/\.\w+$/, '.jpg'));
  await sharp({ create: { width: a.w * 2 + 6, height: a.h * 2 + 6, channels: 3, background: '#000' } })
    .composite([
      { input: a.data, raw, left: 0, top: 0 },
      { input: b.data, raw, left: a.w + 6, top: 0 },
      { input: change, raw, left: 0, top: a.h + 6 },
    ])
    .jpeg({ quality: 88 })
    .toFile(to);
  const n = change.length;
  console.log(`${to}: ${(sum / n).toFixed(2)} of 255 different, ${(light / n).toFixed(2)} brighter`);
}
