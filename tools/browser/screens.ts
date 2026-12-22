/**
 * Takes pictures of every menu and the main states of the screen, in a few seconds, without drawing the valley behind
 * them. For checking layout: a television, a phone, long languages, large text.
 *
 *   npm run browser:screens                     controller 1280x720, phone 844x390, and the stretched test language
 *   npm run browser:screens -- --size 1920x1080 --device keys --lang en-XA --text 1.3
 *   Pictures go to out/screens, or --out folder.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type { Game } from '#app/game.ts';
import type * as Flight from '#features/flight/api.ts';
import { folder, open } from './lib.ts';

interface Page {
  lift: Game;
  autopilot(): Promise<Autopilot>;
}
interface Case {
  readonly size: string;
  readonly device: string;
  readonly lang: string;
  readonly text: string;
}

const { values: o } = parseArgs({
  options: {
    size: { type: 'string' },
    device: { type: 'string', default: 'pad' },
    lang: { type: 'string', default: '' },
    text: { type: 'string', default: '1' },
    out: { type: 'string', default: 'out/screens' },
  },
});
const cases: Case[] = o.size
  ? [{ size: o.size, device: o.device, lang: o.lang, text: o.text }]
  : [
      { size: '1280x720', device: 'pad', lang: '', text: '1' },
      { size: '844x390', device: 'touch', lang: '', text: '1' },
      { size: '1280x720', device: 'keys', lang: 'en-XA', text: '1.15' },
    ];
const out = await folder(o.out);

const run = async ({ size, device, lang, text }: Case): Promise<string[]> => {
  const [width = 1280, height = 720] = size.split('x').map(Number);
  const g = await open({
    width,
    height,
    touch: device === 'touch',
    query: { quality: 'low', held: '', ...(lang ? { lang } : {}) },
  });
  const { page } = g;
  await page.waitForFunction(() => document.body.dataset.ready ?? document.body.dataset.failed, null, {
    timeout: 100_000,
  });
  await page.addStyleTag({
    content: `body { background: linear-gradient(#7fa3c4, #c9d3cf 48%, #6b6a45 50%, #4d472f) }
      #game { opacity: 0 } :root { --text: ${text} !important }`,
  });
  await page.evaluate((device) => {
    const { lift } = window as unknown as Page;
    lift.stage.drawing = false;
    if (device !== 'pad') return;
    // There is no controller plugged into this machine. Pretend, and push a stick once so the prompts follow.
    const pad = {
      id: 'Xbox Wireless Controller',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0.5, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    lift.frame(16);
    pad.axes[2] = 0;
  }, device);

  const tag = `${device}-${size}${lang ? `-${lang}` : ''}`;
  const shot = async (name: string): Promise<void> => {
    await page.evaluate(() => (window as unknown as Page).lift.frame(16));
    await page.waitForTimeout(450);
    await writeFile(`${out}/${tag}-${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 88 }));
  };
  /** Picks the nth line of the menu that is open, counting from the end when negative. */
  const pick = async (n: number): Promise<void> => {
    await page.evaluate((n) => {
      [...document.querySelectorAll<HTMLElement>('[data-item]')].at(n)?.click();
      (window as unknown as Page).lift.frame(16);
    }, n);
    await page.waitForTimeout(60);
  };
  /** So many seconds of the game, or until something happens. */
  const play = (seconds: number, fly = false, until = ''): Promise<void> =>
    page.evaluate(
      async ({ seconds, fly, until }) => {
        const w = window as unknown as Page;
        const pilot = fly ? await w.autopilot() : undefined;
        const seen = new Set<string>();
        const stop = w.lift.sim.listen((e) => seen.add(e.type));
        for (let t = 0; t < seconds && !seen.has(until); t += 1 / 30) {
          pilot?.work();
          w.lift.frame(1000 / 30);
        }
        stop();
      },
      { seconds, fly, until },
    );
  const tap = (action: 'confirm' | 'engine' | 'job'): Promise<void> =>
    page.evaluate((a) => (window as unknown as Page).lift.input.tap(a, false), action);

  await shot('title');
  await pick(-2);
  await shot('options');
  await pick(-1);
  await pick(-1);
  await shot('controls');
  await pick(-1);
  await pick(0);
  await page.waitForFunction(() => document.querySelector('.hud') !== null);
  await play(17);
  await shot('offer');
  await tap('confirm');
  await play(1.2);
  await shot('engine');
  await tap('engine');
  await play(18);
  await play(9, true);
  await shot('flying');
  await play(200, true, 'jobs:paid');
  await play(1.5);
  await shot('paid');
  await tap('confirm');
  await play(0.1);
  await page.evaluate(async () => {
    // The page already has this module. The tool cannot reach into it any other way.
    const path = '/src/features/flight/api.ts';
    const { playerCraft } = (await import(path)) as Pick<typeof Flight, 'playerCraft'>;
    const { sim } = (window as unknown as Page).lift;
    Object.assign(playerCraft(sim.world)!.craft, { wrecked: true, since: 9 });
  });
  await shot('crashed');
  await page.keyboard.press('Escape');
  await shot('pause');
  await g.close();
  return g.errors.filter((e) => !/GL Driver Message/.test(e)).map((e) => `${tag}: ${e.slice(0, 900)}`);
};

const errors = (await Promise.all(cases.map(run))).flat();
for (const e of errors.slice(0, 8)) console.log(e);
console.log(`${cases.length * 9} pictures in ${out}`);
process.exitCode = errors.length > 0 ? 1 : 0;
