/**
 * Plays the first job in a real browser, from the title screen to the pay slip and home again, and takes pictures on
 * the way. The autopilot has the controls and uses them the way a player does. Fails if the job is not paid or the page
 * logs an error.
 *
 *   npm run browser:play
 *   options: --size 1920x1080  --quality high  --device pad|keys|touch  --lang en-XA  --text 1.3  --scale 2
 *            --out folder  --built (dist/)  --only offer,cruise (pictures to take)  --until offer (stop there)
 *
 * Time is stepped by hand and only the pictures are drawn, so it takes about a minute without a graphics card.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type { Game } from '#app/game.ts';
import type { Entity, GameEvent } from '#kernel/index.ts';
import { folder, open } from './lib.ts';

interface Tool {
  lift: Game;
  autopilot(): Promise<Autopilot>;
  settle: (clouds?: boolean) => Promise<void>;
  pilot?: Autopilot;
  pad?: { axes: number[]; buttons: { pressed: boolean; value: number }[] };
  log: string[];
  seen: Record<string, number>;
  /** What one flies. */
  craft?: Entity;
}

/** The pictures, in order: wait for an event (and so many seconds more), or for a time or place. One has the map in it. */
const MOMENTS: readonly { name: string; after: string; wait: number; map?: true }[] = [
  { name: 'camp', after: 'start', wait: 3 },
  { name: 'offer', after: 'jobs:offered', wait: 2.5 },
  { name: 'loading', after: 'jobs:accepted', wait: 7 },
  { name: 'boarding', after: 'jobs:accepted', wait: 11.5 },
  { name: 'aboard', after: 'people:boarded', wait: 2 },
  { name: 'liftoff', after: 'flight:liftoff', wait: 1.6 },
  { name: 'climb', after: 'flight:liftoff', wait: 9 },
  { name: 'river', after: 'flight:liftoff', wait: 22 },
  { name: 'map', after: 'flight:liftoff', wait: 23, map: true },
  { name: 'hail', after: 'landmark:in', wait: 2.5 },
  { name: 'narrows', after: 'at:narrows', wait: 0 },
  { name: 'bridge', after: 'at:bridge', wait: 0 },
  { name: 'out', after: 'at:bridge', wait: 9 },
  { name: 'sorrel', after: 'at:sorrel', wait: 0 },
  { name: 'flare', after: 'at:pad', wait: 0 },
  { name: 'hover', after: 'at:pad', wait: 5 },
  { name: 'touchdown', after: 'flight:touchdown', wait: 1.5 },
  { name: 'unloading', after: 'cargo:unloaded', wait: 2 },
  { name: 'paid', after: 'jobs:paid', wait: 2.5 },
  { name: 'net', after: 'net:joined', wait: 3 },
  { name: 'home', after: 'home:near', wait: 0 },
  { name: 'home-pad', after: 'home:landed', wait: 5 },
];

const { values: o } = parseArgs({
  options: {
    size: { type: 'string', default: '1280x720' },
    quality: { type: 'string', default: 'high' },
    device: { type: 'string', default: 'pad' },
    lang: { type: 'string', default: '' },
    text: { type: 'string', default: '1' },
    scale: { type: 'string', default: '1' },
    out: { type: 'string', default: 'out/play' },
    built: { type: 'boolean', default: false },
    only: { type: 'string', default: '' },
    until: { type: 'string', default: '' },
  },
});
const [width = 1280, height = 720] = o.size.split('x').map(Number);
const only = o.only.split(',').filter(Boolean);
const from = performance.now();
const print = (m: string): void => console.log(`${((performance.now() - from) / 1000).toFixed(1)} s  ${m}`);
const out = await folder(o.out);
const g = await open({
  width,
  height,
  built: o.built,
  touch: o.device === 'touch',
  deviceScaleFactor: Number(o.scale),
  query: { quality: o.quality, held: '', ...(o.lang ? { lang: o.lang } : {}) },
});
const { page } = g;

await page.evaluate(
  async ({ device, text }) => {
    const w = window as unknown as Tool & { lift: { input: { device: string } } };
    w.log = [];
    w.seen = {};
    localStorage.setItem('valley-lift.settings', JSON.stringify({ text: Number(text) }));
    document.documentElement.style.setProperty('--text', text);
    // Pretend the player is holding this. There is no controller plugged into this machine.
    if (device === 'pad') {
      const pad = {
        id: 'Xbox Wireless Controller',
        index: 0,
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
      w.pad = pad;
      pad.axes[2] = 0.5;
      w.lift.frame(16);
      pad.axes[2] = 0;
    }
    await w.settle();
    w.pilot = await w.autopilot();
    // Long enough for a picture of the question.
    w.pilot.patience = 4;
  },
  { device: o.device, text: o.text },
);
print(`ready, drawn by ${await page.evaluate(() => (window as unknown as Tool).lift.stage.driver)}`);

/** Draws the moment and keeps it. */
const picture = async (name: string): Promise<void> => {
  if (only.length > 0 && !only.includes(name)) return;
  const r = await page.evaluate(async () => {
    const { lift, settle } = window as unknown as Tool;
    await settle();
    lift.frame(8);
    lift.frame(8);
    const { calls, triangles } = lift.stage.renderer.info.render;
    return `${calls} draws, ${(triangles / 1000).toFixed(0)}k triangles`;
  });
  // Let the panels finish sliding in.
  await page.waitForTimeout(450);
  await writeFile(`${out}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 90 }));
  print(`${name}: ${r}`);
};

await picture('title');
// Start through the menu, as a player does.
if (o.device === 'pad')
  await page.evaluate(() => {
    const { lift, pad } = window as unknown as Tool;
    const [confirm] = pad!.buttons;
    Object.assign(confirm!, { pressed: true, value: 1 });
    lift.frame(16);
    Object.assign(confirm!, { pressed: false, value: 0 });
    lift.frame(16);
  });
else if (o.device === 'keys') {
  await page.keyboard.press('Enter');
  await page.evaluate(() => (window as unknown as Tool).lift.frame(16));
} else await page.locator('[data-item]').first().tap();
await page.waitForFunction(() => document.querySelector('.hud') !== null);
await page.evaluate(() => {
  const w = window as unknown as Tool;
  const mark = (id: string): void => void (w.seen[id] ??= w.lift.sim.world.time);
  mark('start');
  w.lift.sim.listen((e: GameEvent) => {
    if (e.type === 'physics:hit') return;
    mark(e.type);
    if (e.type === 'flight:engine' && e.data.state === 'running') mark('engine:running');
    if (e.type === 'flight:touchdown') w.craft = e.data.craft;
    if (e.type === 'flight:landed' && w.seen['jobs:paid'] !== undefined) mark('home:landed');
    if (e.type !== 'cargo:moving')
      w.log.push(
        `${w.lift.sim.world.time.toFixed(1).padStart(6)}  ${e.type}  ${JSON.stringify(e.data).slice(0, 70)}`,
      );
  });
});

/** How it went so far. */
const went = { paid: false, stuck: false };
/** Lets time go by until something has happened, and so many seconds more. False if it never did. */
const until = async (after: string, wait: number, flies = true): Promise<boolean> => {
  const r = await page.evaluate(
    async ({ after, wait, flies }) => {
      const w = window as unknown as Tool;
      const { lift, pilot, seen } = w;
      const { stage } = lift;
      stage.drawing = false;
      const near = (id: string, x: number, z: number, r: number): void => {
        const { x: px, z: pz } = stage.focus;
        if (Math.hypot(px - x, pz - z) < r) seen[id] ??= lift.sim.world.time;
      };
      const limit = lift.sim.world.time + 260;
      let frames = 0;
      for (let owed = 0; lift.sim.world.time < limit; frames++) {
        const at = seen[after];
        if (at !== undefined && lift.sim.world.time >= at + wait) break;
        owed += 1 / 30;
        if (owed >= 0.05) {
          if (flies) pilot!.work();
          owed = 0;
        }
        lift.frame(1000 / 30);
        near('at:narrows', -330, 190, 90);
        near('at:bridge', -170, 90, 70);
        near('at:sorrel', 1120, -930, 480);
        near('at:pad', 1120, -930, 55);
        if (seen['jobs:paid'] !== undefined) near('home:near', -880, 1080, 260);
        // Let the page put its own changes on the screen now and then.
        if (frames % 60 === 0) await new Promise((next) => setTimeout(next));
      }
      stage.drawing = true;
      const log = w.log.splice(0);
      return { log, ok: seen[after] !== undefined, paid: seen['jobs:paid'] !== undefined };
    },
    { after, wait, flies },
  );
  for (const l of r.log) console.log(l);
  went.paid ||= r.paid;
  if (r.ok) return true;
  print(`waited in vain for ${after}`);
  went.stuck = true;
  await picture('stuck');
  return false;
};
const map = (): Promise<void> =>
  page.evaluate(() => {
    (window as unknown as Tool).lift.input.tap('map', false);
  });
for (const m of MOMENTS) {
  if (!(await until(m.after, m.wait))) break;
  if (m.map) {
    await map();
    // Long enough to draw all there is to see on it.
    await until(m.after, m.wait + 1);
  }
  await picture(m.name);
  if (m.map) await map();
  if (m.name === o.until) break;
}
// Nobody lands like that on purpose, so say it was so: sheets of the pad come loose, and somebody hammers one down.
if (!went.stuck && !o.until) {
  await page.evaluate(() => {
    const { lift, craft } = window as unknown as Tool;
    const { sim } = lift;
    sim.send('flight:engine', { on: false });
    if (craft !== undefined)
      sim.world.emit('flight:touchdown', { craft, speed: 4.2, drift: 0, grade: 'hard', aloft: 60 });
  });
  for (const [name, after, wait] of [
    ['torn', 'matting:loose', 1],
    ['hammer', 'matting:blow', 0.6],
    ['flat', 'matting:flat', 0.5],
  ] as const) {
    if (!(await until(after, wait, false))) break;
    await picture(name);
  }
}
// A shader is only made when something is drawn with it for the first time. Whatever this flight had no use for, like rain
// or a dog, is made here, so that a mistake in it is found as well.
const made = await page.evaluate(() => {
  const { stage } = (window as unknown as Tool).lift;
  const { renderer, scene, shadows, camera } = stage;
  for (const all of [scene, shadows.casters]) renderer.compile(all, camera);
  for (const p of renderer.info.programs ?? []) p.getUniforms();
  return renderer.info.programs?.length ?? 0;
});
print(`${made} shaders made`);

const errors = g.errors.filter((e) => !/GL Driver Message|GPU stall due to ReadPixels/.test(e));
for (const e of errors.slice(0, 8)) console.log(`page: ${e.slice(0, 1500)}`);
await g.close();
print(went.paid ? 'paid' : 'not paid');
process.exitCode = errors.length > 0 || went.stuck || (!went.paid && !o.until) ? 1 : 0;
