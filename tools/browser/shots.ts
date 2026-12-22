/**
 * Takes pictures of the real game from fixed places, so changes to the look can be seen side by side.
 *
 *   npm run browser:shots                          every viewpoint below, into out/shots
 *   npm run browser:shots -- camp gorge            only these
 *   npm run browser:shots -- "--at=x,y,z,tx,ty,tz" somewhere else; several with ; between them
 *   options: --quality high  --size 1920x1080  --fov 50  --out folder  --name shot  --hud  --wait seconds of play
 *            --job seconds      let the autopilot take the job and fly it this long first
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type { Game } from '#app/game.ts';
import { folder, open } from './lib.ts';

/** Eye, target and lens. */
const VIEWS: Record<string, readonly [number, number, number, number, number, number, number?]> = {
  camp: [-866, 64.4, 1094, -884, 63, 1076, 46],
  'camp-high': [-930, 92, 1135, -872, 62, 1072, 50],
  valley: [-1010, 100, 1190, -640, 60, 640, 55],
  river: [-560, 66, 480, -300, 60, 250, 55],
  gorge: [-262, 84, 118, -80, 76, 34, 58],
  bridge: [-210, 92, 92, -95, 90, 38, 50],
  fields: [420, 128, -300, 1000, 82, -860, 52],
  fennick: [1052, 104, -858, 1130, 88, -940, 50],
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
    hud: { type: 'boolean', default: false },
    wait: { type: 'string', default: '0' },
    job: { type: 'string', default: '0' },
    built: { type: 'boolean', default: false },
  },
});

const wanted: [string, readonly number[]][] = o.at
  ? o.at.split(';').map((s, i, all) => [`${o.name}${all.length > 1 ? i : ''}`, s.split(',').map(Number)])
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
  query: { quality: o.quality, held: '', play: '', debug: '' },
});
await g.page.waitForFunction(() => document.body.dataset.ready ?? document.body.dataset.failed, null, {
  timeout: 100_000,
});
const driver = await g.page.evaluate(() => (window as unknown as { lift: Game }).lift.stage.driver);
say(`ready, drawn by ${driver}`);
await g.page.evaluate(async (seconds) => {
  const { lift, autopilot } = window as unknown as { lift: Game; autopilot: () => Promise<Autopilot> };
  if (seconds <= 0) return;
  const pilot = await autopilot();
  // Play it without drawing. People, doors and rotors move with the picture, so they need their frames.
  lift.stage.draw = () => undefined;
  while (lift.sim.world.time < seconds) {
    pilot.work();
    lift.frame(50);
  }
  delete (lift.stage as Partial<Game['stage']>).draw;
}, Number(o.job));
if (!o.hud) await g.page.addStyleTag({ content: '#ui { visibility: hidden }' });

for (const [i, [name, view]] of wanted.entries()) {
  const r = await g.page.evaluate(
    async ({ view, fov, wait, first }) => {
      const { lift } = window as unknown as { lift: Game };
      const { stage } = lift;
      const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0, lens = fov] = view;
      lift.pose = (camera) => {
        camera.position.set(x, y, z);
        camera.up.set(0, 1, 0);
        camera.lookAt(tx, ty, tz);
        camera.fov = lens;
        camera.updateProjectionMatrix();
        stage.focus.set(tx, ty, tz);
      };
      for (let t = 0; t < wait; t += 0.05) lift.sim.advance(0.05);
      // Clouds are drawn a little at a time. Finish them before the first picture.
      for (let k = 0; first && k < 400 && stage.sky.cloudStep(stage.renderer, 2) < 1; k++)
        await new Promise((next) => setTimeout(next));
      lift.frame(50);
      stage.post.cut();
      lift.frame(17);
      const { calls, triangles } = stage.renderer.info.render;
      return { calls, triangles, eye: stage.post.reading(stage.renderer) };
    },
    { view, fov: Number(o.fov), wait: Number(o.wait), first: i === 0 },
  );
  await writeFile(`${out}/${name}.jpg`, await g.page.screenshot({ type: 'jpeg', quality: 90 }));
  say(
    `${name}: ${r.calls} draws, ${(r.triangles / 1000).toFixed(0)}k triangles, ` +
      `brightness ${r.eye.seen.toFixed(3)}, exposure x${r.eye.pupil.toFixed(2)}`,
  );
}
// The driver grumbles when a screenshot is read back. That is not a fault of the game.
const errors = g.errors.filter((e) => !e.includes('GL Driver Message'));
for (const e of errors.slice(0, 8)) console.log(`page: ${e.slice(0, 1500)}`);
await g.close();
process.exitCode = errors.length > 0 ? 1 : 0;
