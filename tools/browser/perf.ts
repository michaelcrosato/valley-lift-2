/**
 * Measures how long a frame takes in a real browser, at places that are hard work in different ways, and which part of
 * the picture the time goes to. Always says which graphics driver drew it: numbers from a machine without a graphics
 * card say what got slower or faster, and nothing about how the game runs for a player.
 *
 *   npm run browser:perf
 *   options: --quality low,high  --size 1920x1080  --frames 6  --only camp,river  --built (dist/)  --json file
 *            --parts    what each material costs, dearest first
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Game } from '#app/game.ts';
import { open, VIEWS } from './lib.ts';

const { values: o } = parseArgs({
  options: {
    quality: { type: 'string', default: 'high' },
    size: { type: 'string', default: '1280x720' },
    frames: { type: 'string', default: '4' },
    only: { type: 'string', default: '' },
    built: { type: 'boolean', default: false },
    json: { type: 'string', default: '' },
    parts: { type: 'boolean', default: false },
  },
});
const [width = 1280, height = 720] = o.size.split('x').map(Number);
const only = o.only.split(',').filter(Boolean);
const rows: Record<string, string | number>[] = [];
let driver = '';

for (const quality of o.quality.split(',')) {
  const g = await open({ width, height, built: o.built, query: { quality, held: '', play: '' } });
  await g.page.waitForFunction(() => document.body.dataset.ready ?? document.body.dataset.failed, null, {
    timeout: 100_000,
  });
  driver = await g.page.evaluate(() => (window as unknown as { lift: Game }).lift.stage.driver);
  for (const [name, view] of Object.entries(VIEWS)) {
    if (only.length > 0 && !only.includes(name)) continue;
    const r = await g.page.evaluate(
      async ({ view, frames, parts_ }) => {
        const { lift } = window as unknown as { lift: Game };
        const { stage } = lift;
        const { renderer } = stage;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const pixel = new Uint8Array(4);
        // Reading one pixel back waits until everything asked for so far has been drawn.
        // The picture on the screen, because not every other one can be read.
        const settle = (): void => {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        };
        const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0] = view;
        lift.pose = (camera) => {
          camera.position.set(x, y, z);
          camera.lookAt(tx, ty, tz);
          camera.fov = 52;
          camera.updateProjectionMatrix();
          stage.focus.set(tx, ty, tz);
        };
        const flush = (): void => {
          renderer.setRenderTarget(null);
          settle();
        };
        // Once to load what this place needs.
        lift.frame(16);
        lift.frame(16);
        flush();

        const whole: number[] = [];
        const script: number[] = [];
        for (let i = 0; i < frames; i++) {
          const t = performance.now();
          lift.frame(16);
          script.push(performance.now() - t);
          flush();
          whole.push(performance.now() - t);
          await new Promise((next) => setTimeout(next));
        }
        const { calls, triangles } = renderer.info.render;

        // Again, waiting after each part. Slower as a whole, and shows where it goes.
        const parts: Record<string, number> = {};
        const undo: (() => void)[] = [];
        const time = (o: object, method: string, name: string): void => {
          const it = o as Record<string, (...a: unknown[]) => unknown>;
          const real = it[method]!;
          it[method] = function (...a: unknown[]) {
            settle();
            const t = performance.now();
            const back = real.apply(o, a);
            settle();
            parts[name] = (parts[name] ?? 0) + performance.now() - t;
            return back;
          };
          undo.push(() => {
            // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
            delete it[method];
          });
        };
        time(stage.sky, 'work', 'clouds');
        time(stage.shadows, 'draw', 'shadows');
        time(stage.sky, 'haze', 'haze');
        time(stage.post, 'draw', 'post');
        const t = performance.now();
        lift.frame(16);
        flush();
        parts.scene = performance.now() - t - Object.values(parts).reduce((a, b) => a + b, 0);
        for (const u of undo) u();

        // Once more, waiting after every single thing in the scene.
        const materials: Record<string, { ms: number; draws: number; triangles: number }> = {};
        if (parts_) {
          const draw = renderer.renderBufferDirect.bind(renderer);
          renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
            settle();
            const before = renderer.info.render.triangles;
            const t = performance.now();
            draw(camera, scene, geometry, material, object, group);
            settle();
            const m = (materials[material.name || material.type] ??= { ms: 0, draws: 0, triangles: 0 });
            m.ms += performance.now() - t;
            m.draws++;
            m.triangles += renderer.info.render.triangles - before;
          };
          for (let i = 0; i < 2; i++) lift.frame(16);
          renderer.renderBufferDirect = draw;
        }
        const middle = (l: number[]): number => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!;
        return { frame: middle(whole), script: middle(script), calls, triangles, parts, materials };
      },
      { view, frames: Number(o.frames), parts_: o.parts },
    );
    if (o.parts) {
      console.log(`${quality}, ${name}`);
      console.table(
        Object.entries(r.materials)
          .sort((a, b) => b[1].ms - a[1].ms)
          .map(([material, m]) => ({
            material,
            ms: Math.round(m.ms / 2),
            draws: m.draws / 2,
            'k triangles': Number((m.triangles / 2000).toFixed(1)),
          })),
      );
    }
    rows.push({
      quality,
      place: name,
      'frame ms': Math.round(r.frame),
      'script ms': Number(r.script.toFixed(1)),
      draws: r.calls,
      'k triangles': Math.round(r.triangles / 1000),
      ...Object.fromEntries(Object.entries(r.parts).map(([k, v]) => [k, Math.round(v)])),
    });
  }
  await g.close();
}
console.table(rows);
console.log(`${width}x${height}, drawn by ${driver}`);
if (/swiftshader|llvmpipe|software/i.test(driver))
  console.log(
    'This machine has no graphics card. Compare these numbers with each other, not with a real player.',
  );
if (o.json) await writeFile(o.json, JSON.stringify({ driver, width, height, rows }, null, 2));
