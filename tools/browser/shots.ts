/**
 * Takes pictures of the real game from fixed places, so changes to the look can be seen side by side.
 *
 *   npm run browser:shots                          every viewpoint below, into out/shots
 *   npm run browser:shots -- camp gorge            only these
 *   npm run browser:shots -- player --job 20,60    what the player sees, at these seconds of the first job. --view close
 *                                                  or nose for the other two places to watch from
 *   npm run browser:shots -- "--at=x,y,z,tx,ty,tz" somewhere else; several with ; between them
 *   options: --site larkspur    --at is in this place's own axes, with y above its pad
 *            --craft            --at is in the helicopter's own axes and moves along with it: -z is ahead, y -1.75 the skids
 *            --who hedda        --at is in this person's own axes and goes along with them: -z is ahead, y 0 the ground
 *            --hover=x,z,height the helicopter hangs in the air there, so many metres up. A fourth number is its heading in
 *                               degrees, a fifth how fast it is going, m/s. --wait then says for how long. Height 0 is parked
 *            --sling reel       this hangs on a line under the helicopter, or stands ahead of it hooked on: a name in LOADS
 *            --crew             Casper sits in the open door and looks down. Needs a --story of 5 or more
 *            --condition 0.4    this much of the helicopter is in order, the rest is broken
 *            --paint madder,1,0.6   somebody has painted it: how far back on its left and on its right, 0 to 1. Several, each
 *                               over the one before, with ; between them: woad, madder, weld, green
 *            --tub woad,0.8     a tub with so much paint in it stands in the camp, and Dagny goes to work with it
 *            --job 20,45        let the autopilot play this many seconds, and take the pictures at each of these times
 *            --until hay:begun+9,landmark:in/gorge   the same, up to so many seconds after an event, perhaps one with this word
 *                               in it. With --story and --hour the autopilot plays whatever job there is by then
 *            --still            nobody plays, so that --until waits for what others do while the helicopter stays where it is
 *            --quality high  --size 1920x1080  --fov 50  --out folder  --name shot  --hud
 *            --device pad|touch --lang en-XA   with --hud: what is in the player's hands, otherwise keys, and the test language
 *            --hour 17.6        what time it is: 6 is sunrise, 18 is sunset. Several, as in 6,12,18, make a picture at each
 *            --story 3          after so many of the first jobs. After 3 Sorrel has a radio, a pump and a clock. Needs an --hour
 *            --done bicycle,ferry-boat   these jobs are done too. Needs a --story of 5 or more
 *            --next heavy.flour which delivery comes next, by its name in HAULS, or bicycle. Needs a --story
 *            --stock oil=712    so much is in the cellars of Sorrel before the hours go by. Several: oil=712,flour=300
 *            --load game.json   goes on from this saved game, as `sim.save()` of a test or a script gives it
 *            --rain 0.9         a shower where the camera looks, and how hard it rains, 0 to 1. --rain=0.9,x,z puts it there,
 *                               and --rain none is a dry day
 *            --fog 40           so many metres of fog over the river
 *            --wait 2           seconds of play before the picture. Several, as in 0.5,0.7,1.2, make a picture at each
 *            --set uMist=0,uBalance=1/1/1.1   try other numbers in the shaders before writing them down
 *            --clear            no clouds, which saves half a minute when they do not matter
 *            --sky              nothing but the sky
 */
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type * as Hover from '#app/debug/hover.ts';
import type * as Paint from '#app/debug/paint.ts';
import type * as FlightApi from '#features/flight/api.ts';
import type * as GroundApi from '#features/ground/api.ts';
import type * as PeopleApi from '#features/people/api.ts';
import type * as PhysicsApi from '#features/physics/api.ts';
import { fromSite, type Site } from '#world/site.ts';
import type { Game } from '#app/game.ts';
import {
  beginAt,
  folder,
  hireLookout,
  holdPad,
  loadGame,
  makeWeather,
  momentsOf,
  open,
  passTo,
  playTo,
  remember,
  slingOn,
} from './lib.ts';

interface Tool {
  lift: Game;
  settle: (clouds?: boolean) => Promise<void>;
}

/** Eye, target and lens. */
const VIEWS: Record<string, readonly [number, number, number, number, number, number, number?]> = {
  camp: [-866, 64.4, 1094, -884, 63, 1076, 46],
  'camp-high': [-930, 92, 1135, -872, 62, 1072, 50],
  valley: [-1010, 100, 1190, -640, 60, 640, 55],
  river: [-560, 66, 480, -300, 60, 250, 55],
  gorge: [-262, 84, 118, -80, 76, 34, 58],
  bridge: [-210, 92, 92, -95, 90, 38, 50],
  fields: [420, 128, -300, 1000, 82, -860, 52],
  sorrel: [1052, 104, -858, 1130, 88, -940, 50],
  forest: [-700, 128, 1330, -560, 100, 1240, 50],
  peaks: [-900, 160, 1000, 1600, 420, -2600, 40],
};

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    at: { type: 'string' },
    quality: { type: 'string', default: 'high' },
    size: { type: 'string', default: '1280x720' },
    fov: { type: 'string', default: '50' },
    out: { type: 'string', default: 'out/shots' },
    name: { type: 'string', default: 'shot' },
    device: { type: 'string', default: 'keys' },
    lang: { type: 'string', default: '' },
    hud: { type: 'boolean', default: false },
    wait: { type: 'string', default: '0' },
    job: { type: 'string', default: '0' },
    until: { type: 'string' },
    still: { type: 'boolean', default: false },
    view: { type: 'string', default: 'chase' },
    sling: { type: 'string' },
    site: { type: 'string' },
    craft: { type: 'boolean', default: false },
    who: { type: 'string' },
    hover: { type: 'string' },
    crew: { type: 'boolean', default: false },
    condition: { type: 'string' },
    paint: { type: 'string' },
    tub: { type: 'string' },
    hour: { type: 'string' },
    story: { type: 'string' },
    done: { type: 'string' },
    next: { type: 'string' },
    stock: { type: 'string' },
    load: { type: 'string' },
    rain: { type: 'string' },
    fog: { type: 'string' },
    set: { type: 'string', default: '' },
    clear: { type: 'boolean', default: false },
    sky: { type: 'boolean', default: false },
    built: { type: 'boolean', default: false },
  },
});

const site = o.site
  ? (JSON.parse(await readFile(`src/features/${o.site}/site.json`, 'utf8')) as Site)
  : undefined;
/** Eye and target, from a place's own axes to the world's. */
const placed = (v: readonly number[]): number[] => {
  if (!site) return [...v];
  const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0, ...lens] = v;
  const eye = fromSite(site, x, z);
  const to = fromSite(site, tx, tz);
  const base = site.level?.ground ?? 0;
  return [eye.x, base + y, eye.z, to.x, base + ty, to.z, ...lens];
};
const unknown = positionals.filter((n) => n !== 'player' && !(n in VIEWS));
if (unknown.length > 0)
  throw new Error(
    `No viewpoint is called ${unknown.join(', ')}. There are ${Object.keys(VIEWS).join(', ')}.`,
  );
const wanted: [string, readonly number[] | null][] = o.at
  ? o.at
      .split(';')
      .map((s, i, all) => [`${o.name}${all.length > 1 ? i : ''}`, placed(s.split(',').map(Number))])
  : positionals.includes('player')
    ? [[o.name === 'shot' ? 'player' : o.name, null]]
    : Object.entries(VIEWS)
        .filter(([n]) => positionals.length === 0 || positionals.includes(n))
        .map(([n, v]) => [n, v as readonly number[]]);

const [width = 1280, height = 720] = o.size.split('x').map(Number);
const from = performance.now();
const say = (m: string): void => console.log(`${((performance.now() - from) / 1000).toFixed(1)} s  ${m}`);
const out = await folder(o.out);
const g = await open({
  width,
  height,
  built: o.built,
  touch: o.device === 'touch',
  query: { quality: o.quality, held: '', play: '', debug: '', ...(o.lang && { lang: o.lang }) },
});
const driver = await g.page.evaluate(() => (window as unknown as { lift: Game }).lift.stage.driver);
say(`ready, drawn by ${driver}`);
if (!o.hud) await g.page.addStyleTag({ content: '#ui { visibility: hidden }' });
if (o.device === 'pad') await holdPad(g.page);
await loadGame(g.page, o.load);
await g.page.evaluate(
  (set) => {
    const { stage } = (window as unknown as { lift: Game }).lift;
    for (const [name = '', value] of set) {
      const u = stage.uniforms[name] ?? stage.post.uniforms[name];
      if (!u) throw new Error(`No shader has a number called ${name}`);
      u.value = value!.includes('/') ? value!.split('/').map(Number) : Number(value);
    }
    // Light and air are worked out ahead of time, from these numbers.
    if (set.length > 0) {
      stage.relight();
      stage.sky.clouds.renew();
    }
  },
  o.set
    .split(',')
    .filter(Boolean)
    .map((s) => s.split('=')),
);

const moments = momentsOf(o.until ?? o.job);
await remember(g.page);

if (o.sky)
  await g.page.evaluate(() => {
    const { stage } = (window as unknown as { lift: Game }).lift;
    for (const thing of [...stage.scene.children]) if (thing !== stage.sky.mesh) stage.scene.remove(thing);
  });

// The way a player gets there: by pressing the button.
for (let n = ['chase', 'close', 'nose'].indexOf(o.view); n > 0; n--)
  await g.page.evaluate(() => {
    const { lift } = window as unknown as Tool;
    lift.input.tap('view', false);
    lift.stage.drawing = false;
    lift.frame(0);
    lift.stage.drawing = true;
  });

const hours = o.hour?.split(',').map(Number) ?? [];
/** The hour it was last. Before the helicopter hangs in the air, so that people have gone to bed or to work by then. */
let was = hours[0];
await beginAt(g.page, was, o);

/** Rain falls where the pictures are taken, unless it says where. */
const view0 = wanted[0]?.[1];
const spot = view0 ? [view0[0], view0[2]] : o.hover?.split(',').slice(0, 2);
const weather = (): Promise<void> => makeWeather(g.page, { rain: o.rain, fog: o.fog, spot });

if (o.hover)
  await g.page.evaluate(async (where) => {
    const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
    const { putAt } = (await load('/src/app/debug/hover.ts')) as typeof Hover;
    putAt((window as unknown as Tool).lift.sim, where);
  }, o.hover.split(',').map(Number));
await slingOn(g.page, o.sling);
if (o.crew) await hireLookout(g.page);
for (const [what, where] of [
  [o.paint, 'hull'],
  [o.tub, 'tub'],
] as const)
  if (what)
    await g.page.evaluate(
      async ({ what, where }) => {
        const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
        const { paintAsTold } = (await load('/src/app/debug/paint.ts')) as typeof Paint;
        paintAsTold((window as unknown as Tool).lift.sim, what, where);
      },
      { what, where },
    );

const waits = o.wait.split(',').map(Number);
let made = 0;
/** Seconds that go by while a picture is taken. */
const TAKES = 0.067;
for (const [moment, wait, from, hour] of moments.flatMap((t) =>
  waits.flatMap((w, i) =>
    (hours.length > 0 ? hours : [undefined]).map(
      (h) => [t, w, i > 0 ? waits[i - 1]! + TAKES : 0, h] as const,
    ),
  ),
)) {
  const later = hour !== undefined && hour !== was;
  if (later) await passTo(g.page, hour);
  was = hour;
  if (later || made++ === 0) await weather();
  if (from === 0) {
    await playTo(g.page, moment, o.still);
    if (o.condition)
      await g.page.evaluate(async (condition) => {
        const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
        const { playerCraft } = (await load('/src/features/flight/api.ts')) as typeof FlightApi;
        playerCraft((window as unknown as Tool).lift.sim.world)!.craft.condition = condition;
      }, Number(o.condition));
  }
  for (const [name, view] of wanted) {
    const r = await g.page.evaluate(
      async ({ view, fov, wait, clouds, craft, who }) => {
        const { lift, settle } = window as unknown as Tool;
        const { stage } = lift;
        const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0, lens = fov] = view ?? [];
        const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
        // The finished build has no such files, and can only be photographed from fixed places.
        const of = craft
          ? {
              ...((await load('/src/features/flight/api.ts')) as typeof FlightApi),
              ...((await load('/src/features/physics/api.ts')) as typeof PhysicsApi),
            }
          : undefined;
        const people = who
          ? {
              ...((await load('/src/features/people/api.ts')) as typeof PeopleApi),
              ...((await load('/src/features/ground/api.ts')) as typeof GroundApi),
            }
          : undefined;
        const pose: Game['pose'] = (camera) => {
          camera.position.set(x, y, z);
          camera.up.set(0, 1, 0);
          stage.focus.set(tx, ty, tz);
          const { world } = lift.sim;
          const body = of && world.get(of.playerCraft(world)!.entity, of.Body);
          if (body) {
            for (const v of [camera.position, stage.focus]) v.applyQuaternion(body.q).add(body.p);
            camera.up.applyQuaternion(body.q);
          }
          const one = people?.findPerson(world, who ?? '');
          if (people && one) {
            const floor = one.y ?? world.use(people.Ground).height(one.x, one.z);
            const cos = Math.cos(one.heading);
            const sin = Math.sin(one.heading);
            for (const v of [camera.position, stage.focus])
              v.set(one.x + v.x * cos - v.z * sin, floor + v.y, one.z + v.x * sin + v.z * cos);
          }
          camera.lookAt(stage.focus);
          camera.fov = lens;
          camera.updateProjectionMatrix();
        };
        if (view) lift.pose = pose;
        // Smoke, straw and people move with the picture, so they need their frames.
        stage.drawing = false;
        for (let left = wait; left > 0.001; left -= 0.05) lift.frame(Math.min(left, 0.05) * 1000);
        stage.drawing = true;
        await settle(clouds);
        lift.frame(50);
        stage.post.cut();
        lift.frame(17);
        const { calls, triangles } = stage.renderer.info.render;
        return { calls, triangles, eye: stage.post.reading(stage.renderer) };
      },
      {
        view,
        fov: Number(o.fov),
        wait: Math.max(0, wait - from),
        clouds: !o.clear,
        craft: o.craft,
        who: o.who,
      },
    );
    const file = [
      name,
      ...(moments.length > 1 ? [moment.label] : []),
      ...(waits.length > 1 ? [wait] : []),
      ...(hours.length > 1 ? [`${hour}h`] : []),
    ].join('-');
    await writeFile(`${out}/${file}.jpg`, await g.page.screenshot({ type: 'jpeg', quality: 90 }));
    say(
      `${file}: ${r.calls} draws, ${(r.triangles / 1000).toFixed(0)}k triangles, ` +
        `brightness ${r.eye.seen.toFixed(3)}, exposure x${r.eye.pupil.toFixed(2)}`,
    );
  }
}
// The driver grumbles when a screenshot is read back. That is not a fault of the game.
const errors = g.errors.filter((e) => !e.includes('GL Driver Message'));
for (const e of errors.slice(0, 8)) console.log(`page: ${e.slice(0, 1500)}`);
await g.close();
process.exitCode = errors.length > 0 ? 1 : 0;
