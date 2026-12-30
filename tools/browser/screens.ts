/**
 * Takes pictures of every menu and the main states of the screen, in a few seconds, without drawing the valley behind
 * them. For checking layout: a television, a phone, long languages, large text. Fails if a button cannot be reached, or
 * if two things lie on each other that should not.
 *
 *   npm run browser:screens                     controller 1280x720, a phone both ways, and the stretched test language
 *   npm run browser:screens -- --size 1920x1080 --device keys --lang en-XA --text 1.3
 *   Pictures go to out/screens, or --out folder.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type { Game } from '#app/game.ts';
import type { Kept } from '#app/games.ts';
import type * as Flight from '#features/flight/api.ts';
import type { CraftData } from '#features/flight/api.ts';
import type * as Hover from '#app/debug/hover.ts';
import { folder, makeWeather, open, slingOn, tellStory } from './lib.ts';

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

/** What there is to look around with. */
interface Seeing {
  readonly page: Awaited<ReturnType<typeof open>>['page'];
  /** A picture under this name, and a look whether every button can be reached. */
  readonly shot: (name: string) => Promise<void>;
  /** Picks the nth line of the menu that is open, counting from the end when negative. */
  readonly pick: (n: number) => Promise<void>;
  /** So many seconds of the game. */
  readonly play: (seconds: number, fly?: boolean) => Promise<unknown>;
  /**
   * Until something happens (`jobs:offered`, or `jobs:offered/hay.hats` if it has to be that one), or until something is on
   * the screen (`.lie-down`). The autopilot flies if it is asked to.
   */
  readonly until: (event: string, most: number, fly?: boolean) => Promise<void>;
  readonly tap: (action: 'confirm' | 'engine' | 'job' | 'rest' | 'drop' | 'tune' | 'map') => Promise<void>;
  /** Changes something about the helicopter. */
  readonly craft: (change: Partial<CraftData>) => Promise<void>;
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
      { size: '390x844', device: 'touch', lang: 'en-XA', text: '1' },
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
      const cover = there?.closest('.dialog, .paper, .chart, .wreck');
      return !there || !(b.contains(there) || (cover && !cover.contains(b)));
    })
    .map((b) => b.textContent.trim() || b.className);

/** What lies on something else. A paper may cover the dials, because it is read and goes, but nothing that is said. */
const crossed = (): string[] => {
  const all = [...document.querySelectorAll<HTMLElement>('.slot:not(.world, .buttons) > *, .rounds > *')]
    .map((el) => ({
      box: el.getBoundingClientRect(),
      name: `${el.className} “${el.textContent.trim().slice(0, 24)}”`,
      paper: el.matches('.paper, .chart'),
      said: el.closest('.foot') !== null,
      // What is fading away is as good as gone.
      seen: !el.matches('.gone') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    }))
    .filter(({ box, seen }) => seen && box.width > 1 && box.height > 1);
  return all.flatMap((a, i) =>
    all
      .slice(i + 1)
      .filter((b) => {
        if ((a.paper && !b.said) || (b.paper && !a.said)) return false;
        const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        return across > 3 && down > 3;
      })
      .map((b) => `${a.name} lies on ${b.name}`),
  );
};

let pictures = 0;
/** Opens the game, at the title or in the middle of a new game, and goes through what `see` wants to look at. */
const visit = async (
  { size, device, lang, text }: Case,
  begun: boolean,
  see: (s: Seeing) => Promise<void>,
): Promise<string[]> => {
  const [width = 1280, height = 720] = size.split('x').map(Number);
  const g = await open({
    width,
    height,
    touch: device === 'touch',
    query: { quality: 'low', held: '', ...(begun ? { play: '' } : {}), ...(lang ? { lang } : {}) },
  });
  const { page } = g;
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
    faults.push(...(await page.evaluate(crossed)).map((c) => `${tag}: on "${name}" ${c}`));
  };
  const pick = async (n: number): Promise<void> => {
    await page.evaluate((n) => {
      [...document.querySelectorAll<HTMLElement>('[data-item]')].at(n)?.click();
      (window as unknown as Page).lift.frame(16);
    }, n);
    await page.waitForTimeout(60);
  };
  const play = (seconds: number, fly = false): Promise<unknown> => until('', seconds, fly);
  const until = async (event: string, most: number, fly = false): Promise<void> => {
    const came = await page.evaluate(
      async ({ event, most, fly }) => {
        const w = window as unknown as Page;
        const pilot = fly ? await w.autopilot() : undefined;
        // Long enough for a question to be seen.
        if (pilot) pilot.patience = 4;
        let came = false;
        const [type, word = ''] = event.split('/');
        const stop = w.lift.sim.listen((e) => {
          came ||= e.type === type && JSON.stringify(e.data).includes(word);
        });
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
  const tap: Seeing['tap'] = (action) =>
    page.evaluate((a) => (window as unknown as Page).lift.input.tap(a, false), action);

  await see({ page, shot, pick, play, until, tap, craft });
  await g.close();
  const errors = g.errors.filter((e) => !/GL Driver Message/.test(e));
  return [...faults, ...errors.map((e) => `${tag}: ${e.slice(0, 900)}`)];
};

/** The menus, and everything there is on the way through the first job, a crash and a rest. */
const first = async ({ page, shot, pick, play, until, tap, craft }: Seeing): Promise<void> => {
  // As it is with three saved games.
  const keep = (many: number): Promise<void> =>
    page.evaluate(async (many) => {
      const path = '/src/app/screens/title.tsx';
      const { games } = (await import(path)) as { games: { value: readonly Kept[] } };
      games.value = (['auto', 'second', 'third'] as const).slice(0, many).map((slot, i) => ({
        slot,
        when: Date.UTC(2027, 10, 28 - i, 21, 45),
        build: '',
        data: {} as Kept['data'],
        about: [
          { id: 'rest.day', values: { day: 12 * i + 1 } },
          { id: 'outfit.money', values: { amount: 340 + 21450 * i } },
        ],
      }));
      await new Promise((r) => setTimeout(r));
    }, many);
  await keep(3);
  await shot('title-games');
  await pick(1);
  await shot('games');
  await pick(-1);
  await pick(2);
  await shot('new');
  await pick(-1);
  await keep(0);
  await shot('title');
  await pick(-2);
  await shot('options');
  if (await page.evaluate(() => document.documentElement.dataset.device !== 'touch')) {
    await pick(1);
    await pick(4);
    await page.waitForFunction(() => document.querySelector('.own .waits') !== null);
    await shot('own');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('.own .waits') === null);
    await pick(-1);
  }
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
  // On the ground the whole valley lies on one's knees.
  await tap('map');
  await play(1.5);
  await shot('map-whole');
  await tap('map');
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
  await tap('map');
  await play(1, true);
  await shot('map');
  await tap('map');
  await until('question', 90, true);
  await shot('question');
  await tap('map');
  await play(0.3, true);
  await shot('question-map');
  await tap('map');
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
  // The other receiver on Dagny's table: just before the news, with a hand on the knob.
  await page.evaluate(() => {
    (window as unknown as Page).lift.sim.send('clock:pass', { until: 17.95 });
  });
  await until('.tuner-offer', 40);
  await shot('dial-offer');
  await tap('tune');
  await until('.tuner', 2);
  await page.evaluate(() => {
    (window as unknown as Page).lift.sim.send('dial:tune', { to: 782 });
  });
  await play(14);
  await shot('dial');
  await tap('tune');
  await play(1);
  await page.keyboard.press('Escape');
  await shot('pause');
  await pick(-2);
  await page.waitForSelector('.radio-log');
  await shot('said');
};

/** What the weather brings: a paper with more on it than any other, a landing in a field, and a morning in fog. */
const later = async ({ page, shot, play, until, tap, craft }: Seeing): Promise<void> => {
  /** In the air somewhere, or on the ground at height 0. */
  const place = (x: number, z: number, height: number, speed: number): Promise<void> =>
    page.evaluate(
      async ([x, z, height, speed]) => {
        const path = '/src/app/debug/hover.ts';
        const { hoverAt } = (await import(path)) as typeof Hover;
        hoverAt((window as unknown as Page).lift.sim, x, z, height, (225 * Math.PI) / 180, speed);
      },
      [x, z, height, speed] as const,
    );
  // The afternoon of the first day is dry in every game.
  await tellStory(page, 12.6, 2);
  await until('jobs:offered/hay.hats', 90);
  await play(1);
  await shot('hats');
  await tap('confirm');
  await until('.pad-aid.on .spare', 250, true);
  await play(5, true);
  await shot('field');
  await until('jobs:paid', 250, true);
  await play(1.5);
  await shot('hats-paid');
  await tap('confirm');
  // Something on a line: in the air, pressed too short, and on the ground.
  await place(-1000, 1600, 9.5, 0);
  await slingOn(page, 'reel');
  await play(1);
  await tap('drop');
  await play(0.5);
  await shot('hook-air');
  const lower = (climb: number): Promise<void> =>
    page.evaluate((climb) => {
      (window as unknown as Page).lift.input.touch.climb = climb;
    }, climb);
  await lower(-1);
  await until('hook:set', 60);
  await lower(0);
  await play(1.5);
  await shot('hook-down');
  await tap('drop');
  await play(0.5);
  await makeWeather(page, { fog: '40' });
  await tellStory(page, 6.6, 0);
  await place(-640, 840, 50, 10);
  await until('earshot:blow', 60);
  await shot('heard');
  await tap('map');
  await play(1);
  await shot('map-lost');
  await tap('map');
  await place(-880, 1080, 0, 0);
  await craft({ engine: 'off' });
  await until('.lie-down', 60);
  await shot('fog');
};

/** Paid by the piece, for something open that slops, on a spot between wires that somebody shows with a light. */
const evening = async ({ page, shot, play, until, tap }: Seeing): Promise<void> => {
  await tellStory(page, 17.3, 5);
  await until('jobs:offered/lineside.supper', 90);
  await play(1);
  await shot('supper');
  await tap('confirm');
  await until('.pot', 60, true);
  await play(4, true);
  await shot('pot');
  await until('.pad-aid.on .blades:not([r="0"])', 200, true);
  await play(5, true);
  await shot('lantern');
  await until('jobs:paid', 200, true);
  await play(1.5);
  await shot('supper-paid');
};

const run = async (c: Case): Promise<string[]> => [
  ...(await visit(c, false, first)),
  ...(await visit(c, true, later)),
  ...(await visit(c, true, evening)),
];
const errors = (await Promise.all(cases.map(run))).flat();
for (const e of errors.slice(0, 20)) console.log(e);
console.log(`${pictures} pictures in ${out}`);
process.exitCode = errors.length > 0 ? 1 : 0;
