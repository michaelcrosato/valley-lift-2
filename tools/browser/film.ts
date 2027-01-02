/**
 * A strip of pictures of something that moves, because a still picture cannot show how flying looks. It flies a short plan
 * and takes a picture every so often, all on one sheet, with the seconds in the corner of each.
 *
 *   npm run browser:film -- --hover=-980,1600,1.5 --fly "1; pitch=1 4; 3"    wait, forward for four seconds, let go
 *   npm run browser:film -- --job 150 --for 8                                the autopilot, from second 150 of the first job
 *   npm run browser:film -- --story 3 --hour 8.6 --job wire:taken/far --for 9   or from an event on, as --until in shots.ts
 *
 *   options: --hover=x,z,height,heading,speed   where it starts in the air, as in shots.ts. Without it, parked at the camp
 *            --fly "roll=1,pitch=0.4 3; climb=-1 2"   what the hands do: axes from -1 to 1 and for how long, with ; between
 *            --every 0.5     seconds between pictures, and --from 2 when the first is taken
 *            --view close    or nose, for the other two places to watch from
 *            --break 1.5,tree   when its blades hit something, and what: tree, wire, rotor, building, ground or water
 *            --rate 60       frames a second the game runs at between the pictures
 *            --hour 17.6     what time it is: 6 is sunrise, 18 is sunset
 *            --story 3       after so many of the first jobs. After 3 Sorrel has a radio, a pump and a clock. Needs an --hour
 *            --done bicycle --next heavy.flour --stock oil=712 --rain 0.9 --fog 40 --sling reel
 *            --load game.json   all of them as in shots.ts
 *            --crew          Casper sits in the open door, as in shots.ts
 *            --hud  --clear  --condition 0.4  --quality low  --size 640x360  --columns 4  --out out/film  --name film
 *
 * Beside the sheet it writes a .json with where the helicopter was in the picture at every single frame.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type * as Hover from '#app/debug/hover.ts';
import type { Game } from '#app/game.ts';
import type * as FlightApi from '#features/flight/api.ts';
import type * as PhysicsApi from '#features/physics/api.ts';
import {
  beginAt,
  folder,
  hireLookout,
  loadGame,
  makeWeather,
  momentsOf,
  open,
  planOf,
  playTo,
  remember,
} from './lib.ts';

/** One frame: seconds, across and up in the picture from -1 to 1, metres from the eye, knots, feet, shake. */
type Seen = readonly [number, number, number, number, number, number, number];

const { values: o } = parseArgs({
  options: {
    fly: { type: 'string', default: '' },
    hover: { type: 'string' },
    job: { type: 'string', default: '0' },
    for: { type: 'string', default: '6' },
    every: { type: 'string', default: '0.5' },
    from: { type: 'string', default: '0' },
    break: { type: 'string', default: '' },
    rate: { type: 'string', default: '60' },
    hour: { type: 'string' },
    story: { type: 'string' },
    done: { type: 'string' },
    next: { type: 'string' },
    stock: { type: 'string' },
    load: { type: 'string' },
    rain: { type: 'string' },
    fog: { type: 'string' },
    view: { type: 'string', default: 'chase' },
    condition: { type: 'string', default: '1' },
    sling: { type: 'string' },
    crew: { type: 'boolean', default: false },
    hud: { type: 'boolean', default: false },
    clear: { type: 'boolean', default: false },
    quality: { type: 'string', default: 'low' },
    size: { type: 'string', default: '640x360' },
    columns: { type: 'string', default: '4' },
    out: { type: 'string', default: 'out/film' },
    name: { type: 'string', default: 'film' },
  },
});

const plan = planOf(o.fly);
const whole = plan.length > 0 ? plan.reduce((n, p) => n + p.seconds, 0) : Number(o.for);

const [width = 640, height = 360] = o.size.split('x').map(Number);
const out = await folder(o.out);
const g = await open({ width, height, query: { quality: o.quality, held: '', play: '', debug: '' } });
if (!o.hud) await g.page.addStyleTag({ content: '#ui { visibility: hidden }' });
await loadGame(g.page, o.load);
await beginAt(g.page, o.hour ? Number(o.hour) : undefined, o);
await makeWeather(g.page, { rain: o.rain, fog: o.fog, spot: o.hover?.split(',').slice(0, 2) });
if (o.crew) await hireLookout(g.page);
if (o.job !== '0') {
  await remember(g.page);
  await playTo(g.page, momentsOf(o.job)[0]!);
}

await g.page.evaluate(
  async ({ hover, sling, condition, view, clouds }) => {
    const { lift, settle } = window as unknown as {
      lift: Game;
      settle: (clouds?: boolean) => Promise<void>;
    };
    const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
    const { stage } = lift;
    stage.drawing = false;
    for (let n = ['chase', 'close', 'nose'].indexOf(view); n > 0; n--) {
      lift.input.tap('view', false);
      lift.frame(0);
    }
    const { putAt, slingOn } = (await load('/src/app/debug/hover.ts')) as typeof Hover;
    if (hover) putAt(lift.sim, hover);
    if (sling) slingOn(lift.sim, sling);
    // Let it find its balance before anybody watches.
    if (hover && !hover[4]) for (let i = 0; i < 180; i++) lift.frame(1000 / 60);
    const { playerCraft } = (await load('/src/features/flight/api.ts')) as typeof FlightApi;
    playerCraft(lift.sim.world)!.craft.condition = condition;
    stage.drawing = true;
    await settle(clouds);
    lift.frame(17);
    stage.post.cut();
    lift.frame(17);
  },
  {
    hover: o.hover?.split(',').map(Number),
    sling: o.sling,
    condition: Number(o.condition),
    view: o.view,
    clouds: !o.clear,
  },
);

const [breaks = '', cause = 'tree'] = o.break.split(',');
let broken = breaks === '';
const seen: Seen[] = [];
/** Lets the game run for a while without drawing, and draws only the last frame. */
const run = async (from: number, to: number): Promise<void> => {
  const got = await g.page.evaluate(
    async ({ from, to, rate, plan, free, breaks, cause }) => {
      const { lift, autopilot } = window as unknown as { lift: Game; autopilot: () => Promise<Autopilot> };
      const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
      const { crash, playerCraft } = (await load('/src/features/flight/api.ts')) as typeof FlightApi;
      const { Body } = (await load('/src/features/physics/api.ts')) as typeof PhysicsApi;
      const { stage, input } = lift;
      const pilot = free ? await autopilot() : undefined;
      const got: number[][] = [];
      const frames = Math.max(1, Math.round((to - from) * rate));
      for (let i = 1; i <= frames; i++) {
        const t = from + (i / frames) * (to - from);
        if (pilot) pilot.work();
        else {
          let left = t - 1e-6;
          const now = plan.find((p) => (left -= p.seconds) < 0) ?? plan.at(-1);
          for (const axis of ['pitch', 'roll', 'yaw', 'climb'] as const)
            input.touch[axis] = now?.stick[axis] ?? 0;
        }
        stage.drawing = i === frames;
        lift.frame(1000 / rate);
        const { entity, craft } = playerCraft(lift.sim.world)!;
        // Once is enough. The autopilot has it brought home and carries on.
        if (t > breaks - 1e-6) {
          crash(lift.sim.world, entity, craft, cause);
          breaks = Infinity;
        }
        const { p } = lift.sim.world.need(entity, Body);
        const at = stage.camera.position.clone().set(p.x, p.y, p.z);
        const far = at.distanceTo(stage.camera.position);
        at.project(stage.camera);
        const { speed, height, shake } = craft.read;
        got.push([t, at.x, at.y, far, speed * 1.944, height * 3.281, shake]);
      }
      return got;
    },
    {
      ...{ from, to, rate: Number(o.rate), plan, free: plan.length === 0 },
      ...{ breaks: broken ? Infinity : Number(breaks), cause: cause as FlightApi.CrashCause },
    },
  );
  broken ||= to > Number(breaks) - 1e-6;
  seen.push(...(got as unknown as Seen[]));
};

const every = Number(o.every);
const pictures: Buffer[] = [];
let last = -1 / 60;
for (let t = Number(o.from); t <= whole + 1e-6; t += every) {
  await run(last, t);
  last = t;
  const shot = await g.page.screenshot({ type: 'jpeg', quality: 90 });
  const label = `<svg width="${width}" height="${height}"><text x="10" y="${Math.round(height * 0.56)}" font-family="sans-serif" font-size="${Math.round(height / 18)}" font-weight="bold" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${t.toFixed(1)} s</text></svg>`;
  pictures.push(
    await sharp(shot)
      .composite([{ input: Buffer.from(label) }])
      .toBuffer(),
  );
  const [, x, y, far, knots, feet, shake] = seen.at(-1)!;
  console.log(
    `${t.toFixed(2).padStart(6)} s  at ${(x * 50).toFixed(1).padStart(6)}% ${(y * 50).toFixed(1).padStart(6)}%  ` +
      `${far.toFixed(1).padStart(5)} m away  ${knots.toFixed(0).padStart(3)} kt  ${feet.toFixed(0).padStart(4)} ft  shake ${shake.toFixed(2)}`,
  );
}

const columns = Math.min(Number(o.columns), pictures.length);
const rows = Math.ceil(pictures.length / columns);
const gap = 4;
await sharp({
  create: {
    width: columns * (width + gap) + gap,
    height: rows * (height + gap) + gap,
    channels: 3,
    background: '#111',
  },
})
  .composite(
    pictures.map((input, i) => ({
      input,
      left: gap + (i % columns) * (width + gap),
      top: gap + Math.floor(i / columns) * (height + gap),
    })),
  )
  .jpeg({ quality: 88 })
  .toFile(`${out}/${o.name}.jpg`);
await writeFile(`${out}/${o.name}.json`, JSON.stringify(seen));
console.log(`${out}/${o.name}.jpg`);
// The driver grumbles when a screenshot is read back. That is not a fault of the game.
const errors = g.errors.filter((e) => !e.includes('GL Driver Message'));
for (const e of errors.slice(0, 8)) console.log(`page: ${e.slice(0, 1500)}`);
await g.close();
process.exitCode = errors.length > 0 ? 1 : 0;
