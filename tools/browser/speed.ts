/**
 * Takes the same moment of a fast, low flight with and without the blur that speed gives, and checks that the ground close by
 * is smeared while the helicopter and the far hills are not.
 *
 *   npm run browser:speed
 *
 *   options: --hover=x,z,height,heading,speed  --fly "pitch=0.4 2"   another flight, as in film.ts. Only for the pictures
 *            --view nose  --quality high  --size 1280x720  --out out/speed
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import type { Game } from '#app/game.ts';
import type * as Hover from '#app/debug/hover.ts';
import { folder, open, planOf } from './lib.ts';

const { values: o } = parseArgs({
  options: {
    hover: { type: 'string', default: '-1000,1600,7,90,40' },
    fly: { type: 'string', default: 'pitch=0.4 1.5' },
    view: { type: 'string', default: 'chase' },
    quality: { type: 'string', default: 'medium' },
    size: { type: 'string', default: '480x270' },
    out: { type: 'string', default: 'out/speed' },
  },
});
const [width = 480, height = 270] = o.size.split('x').map(Number);
const out = await folder(o.out);
const g = await open({ width, height, query: { quality: o.quality, held: '', play: '' } });
await g.page.waitForFunction(() => document.body.dataset.ready ?? document.body.dataset.failed, null, {
  timeout: 100_000,
});
const taken = await g.page.evaluate(
  async ({ from, hover, plan, turns }) => {
    const { hoverAt } = (await import(/* @vite-ignore */ from)) as typeof Hover;
    const { lift } = window as unknown as { lift: Game };
    const { stage } = lift;
    const [x = 0, z = 0, up = 0, heading = 0, speed = 0] = hover;
    hoverAt(lift.sim, x, z, up, (heading * Math.PI) / 180, speed);
    // Nobody looks at the pictures on the way there.
    stage.drawing = false;
    for (let i = 0; i < turns; i++) {
      lift.input.tap('view', false);
      lift.frame(16);
    }
    for (const p of plan) {
      Object.assign(lift.input.touch, p.stick);
      for (let t = 0; t < p.seconds; t += 1 / 60) lift.frame(1000 / 60);
    }
    await (window as unknown as { settle: () => Promise<void> }).settle();
    stage.drawing = true;
    lift.frame(1000 / 60);
    const shot = (): string => {
      stage.draw(lift.time, 0);
      return stage.renderer.domElement.toDataURL('image/png').split(',')[1]!;
    };
    const { shutter } = stage;
    const smeared = shot();
    stage.shutter = 0;
    const sharp = shot();
    // Where the middle of the hull is, from 0 to 1.
    const hull = stage.riding!.of.localToWorld(stage.focus.clone().set(0, 0, 1)).project(stage.camera);
    return { smeared, sharp, shutter, hull: [hull.x * 0.5 + 0.5, 0.5 - hull.y * 0.5] as const };
  },
  {
    from: '/src/app/debug/hover.ts',
    hover: o.hover.split(',').map(Number),
    plan: planOf(o.fly),
    turns: { chase: 0, close: 1, nose: 2 }[o.view] ?? 0,
  },
);
await g.close();

const pictures = await Promise.all(
  (['smeared', 'sharp'] as const).map(async (name) => {
    const png = Buffer.from(taken[name], 'base64');
    await writeFile(`${out}/${name}.png`, png);
    return sharp(png).greyscale().raw().toBuffer();
  }),
);
const [smeared, clear] = pictures as [Buffer, Buffer];
/** Looks at a part of the picture, all from 0 to 1: how much the two differ, and how rough each is from row to row. */
const look = (left: number, top: number, right: number, bottom: number): [number, number, number] => {
  let differ = 0;
  let a = 0;
  let b = 0;
  let n = 0;
  for (let y = Math.floor(top * height); y < Math.floor(bottom * height) - 1; y++)
    for (let x = Math.floor(left * width); x < right * width; x++) {
      const i = y * width + x;
      differ += Math.abs(smeared[i]! - clear[i]!);
      a += Math.abs(smeared[i]! - smeared[i + width]!);
      b += Math.abs(clear[i]! - clear[i + width]!);
      n++;
    }
  return [differ / n, a / n, b / n];
};
const [hx, hy] = taken.hull;
const [far] = look(0, 0, 1, 0.3);
const [hull] = look(hx - 0.012, hy - 0.03, hx + 0.012, hy + 0.03);
const [, after, before] = look(0.3, 0.86, 0.42, 1);
console.log(
  `sky and hills change by ${far.toFixed(2)} of 255, the hull by ${hull.toFixed(2)}, and the ground close by is ${after.toFixed(1)} rough where it was ${before.toFixed(1)}`,
);
console.log(`${out}/smeared.png and sharp.png`);
if (process.argv.length <= 2 && (far > 0.6 || hull > 0.3 || after > 0.7 * before)) {
  console.log('Speed is not drawn as it should be.');
  process.exitCode = 1;
}
