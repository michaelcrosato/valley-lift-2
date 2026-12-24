/**
 * Takes pictures of every menu and the main states of the screen, in a few seconds, without drawing the valley behind
 * them. For checking layout: a television, a phone, long languages, large text. Fails if a button cannot be reached.
 *
 *   npm run browser:screens                     controller 1280x720, a phone both ways, and the stretched test language
 *   npm run browser:screens -- --size 1920x1080 --device keys --lang en-XA --text 1.3
 *   Pictures go to out/screens, or --out folder.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type { Game } from '#app/game.ts';
import type * as Flight from '#features/flight/api.ts';
import type { CraftData } from '#features/flight/api.ts';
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
      { size: '390x844', device: 'touch', lang: '', text: '1' },
      { size: '1280x720', device: 'keys', lang: 'en-XA', text: '1.15' },
    ];
const out = await folder(o.out);

/** Buttons that are off the screen or under something else. Lines of a menu that scrolls are allowed to be away. */
const buried = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('#ui button')]
    .filter((b) => {
      const panel = b.closest('.panel');
      if (panel && panel.scrollHeight > panel.clientHeight) return false;
      if (getComputedStyle(b).visibility === 'hidden') return false;
      const { left, top, width, height } = b.getBoundingClientRect();
      if (width === 0) return false;
      const there = document.elementFromPoint(left + width / 2, top + height / 2);
      // A menu or a paper may cover the buttons behind it.
      const cover = there?.closest('.dialog, .paper, .wreck');
      return !there || !(b.contains(there) || (cover && !cover.contains(b)));
    })
    .map((b) => b.textContent.trim() || b.className);

let pictures = 0;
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
  const faults: string[] = [];
  /** Changes something about the helicopter. */
  const craft = (change: Partial<CraftData>): Promise<void> =>
    page.evaluate(async (change) => {
      // The page already has this module. The tool cannot reach into it any other way.
      const path = '/src/features/flight/api.ts';
      const { playerCraft } = (await import(path)) as Pick<typeof Flight, 'playerCraft'>;
      const { sim } = (window as unknown as Page).lift;
      Object.assign(playerCraft(sim.world)!.craft, change);
    }, change);
  const shot = async (name: string): Promise<void> => {
    await page.evaluate(() => (window as unknown as Page).lift.frame(16));
    await page.waitForTimeout(450);
    await writeFile(`${out}/${tag}-${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 88 }));
    pictures++;
    faults.push(...(await page.evaluate(buried)).map((b) => `${tag}: on "${name}" nobody can reach "${b}"`));
  };
  /** Picks the nth line of the menu that is open, counting from the end when negative. */
  const pick = async (n: number): Promise<void> => {
    await page.evaluate((n) => {
      [...document.querySelectorAll<HTMLElement>('[data-item]')].at(n)?.click();
      (window as unknown as Page).lift.frame(16);
    }, n);
    await page.waitForTimeout(60);
  };
  /** So many seconds of the game. */
  const play = (seconds: number, fly = false): Promise<unknown> => until('', seconds, fly);
  /** Until something happens, or until something is on the screen. The autopilot flies if it is asked to. */
  const until = async (event: string, most: number, fly = false): Promise<void> => {
    const came = await page.evaluate(
      async ({ event, most, fly }) => {
        const w = window as unknown as Page;
        const pilot = fly ? await w.autopilot() : undefined;
        // Long enough for a question to be seen.
        if (pilot) pilot.patience = 4;
        let came = false;
        const stop = w.lift.sim.listen((e) => (came ||= e.type === event));
        // A question is open for as long as nobody answers, which is before it is an event.
        const mark = event === 'question' ? '.answers' : event.startsWith('.') ? event : undefined;
        for (let t = 0; t < most && !came; t += 1 / 30) {
          pilot?.work();
          w.lift.frame(1000 / 30);
          if (!mark) continue;
          came ||= document.querySelector(mark) !== null;
          if (Math.round(t * 30) % 15 === 0) await new Promise((r) => setTimeout(r));
        }
        stop();
        return came;
      },
      { event, most, fly },
    );
    if (event && !came) throw new Error(`${tag}: no ${event} within ${most} s`);
  };
  const tap = (action: 'confirm' | 'engine' | 'job' | 'rest'): Promise<void> =>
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
  await until('jobs:offered', 60);
  await play(2);
  await shot('offer');
  await tap('confirm');
  await play(1.2);
  await shot('engine');
  await until('flight:liftoff', 90, true);
  await play(8, true);
  await shot('flying');
  // Everything at once: a third gauge, a warning, and somebody with an opinion.
  await craft({ condition: 0.24, fuel: 70 });
  await play(5, true);
  await shot('hurt');
  await craft({ condition: 1, fuel: 400 });
  await tap('job');
  await play(0.4, true);
  await shot('paper');
  await tap('job');
  await until('question', 90, true);
  await shot('question');
  await until('jobs:paid', 200, true);
  await play(1.5);
  await shot('paid');
  await tap('confirm');
  await play(0.1);
  await craft({ wrecked: true, since: 0 });
  await play(3);
  await shot('crashed');
  // Home again, and nothing to do there.
  await tap('confirm');
  await until('player:ready', 20);
  await until('.lie-down', 60);
  await shot('rest');
  await tap('rest');
  await play(2.5);
  await shot('hours');
  await tap('confirm');
  await until('rest:over', 10);
  await play(1);
  await page.keyboard.press('Escape');
  await shot('pause');
  await g.close();
  const errors = g.errors.filter((e) => !/GL Driver Message/.test(e));
  return [...faults, ...errors.map((e) => `${tag}: ${e.slice(0, 900)}`)];
};

const errors = (await Promise.all(cases.map(run))).flat();
for (const e of errors.slice(0, 8)) console.log(e);
console.log(`${pictures} pictures in ${out}`);
process.exitCode = errors.length > 0 ? 1 : 0;
