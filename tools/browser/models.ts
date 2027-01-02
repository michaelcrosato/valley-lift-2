/**
 * Looks at models close up, standing on real grass in the game's own light, before anything in the game uses them.
 *
 *   npm run browser:models -- countryside                every part of assets/built/places/countryside.glb, on one sheet
 *   npm run browser:models -- countryside barn wall      only parts whose name starts like that
 *   options: --turn 30      degrees each part is turned, seen from above. 0 shows its front
 *            --high 0.35    how far the camera stands above it, as a share of its distance
 *            --close 0.6    nearer than usual, or further with more than 1
 *            --hide a,b     leaves out parts that hang on others
 *            --size 480x360 --quality high --columns 4 --out folder --clouds
 *
 * Parts called x-near, x-mid and x-far stand side by side in one picture, so a jump between them is easy to spot.
 */
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import type * as SolidApi from '#view/solid.ts';
import type { Assets } from '#view/assets.ts';
import type { Game } from '#app/game.ts';
import type { Box3, Mesh, Object3D, Vector3 } from 'three';
import { folder, open } from './lib.ts';

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    turn: { type: 'string', default: '32' },
    high: { type: 'string', default: '0.3' },
    close: { type: 'string', default: '1' },
    hide: { type: 'string', default: '' },
    size: { type: 'string', default: '480x360' },
    quality: { type: 'string', default: 'high' },
    columns: { type: 'string', default: '4' },
    out: { type: 'string', default: 'out/models' },
    clouds: { type: 'boolean', default: false },
  },
});
const [model, ...only] = positionals;
if (!model) throw new Error('Which model? For example: npm run browser:models -- countryside');
const [width = 480, height = 360] = o.size.split('x').map(Number);

interface Tool {
  lift: Game & { assets: Assets };
  settle: (clouds?: boolean) => Promise<void>;
  show?: (names: readonly string[], turn: number, high: number, close: number) => string;
}

const g = await open({ width, height, query: { quality: o.quality, held: '', play: '', debug: '' } });
await g.page.addStyleTag({ content: '#ui { visibility: hidden }' });
const parts = await g.page.evaluate(
  async ({ model, clouds, hide }) => {
    const w = window as unknown as Tool;
    const { lift } = w;
    const { stage } = lift;
    const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
    const { solidsFor } = (await load('/src/view/solid.ts')) as typeof SolidApi;
    const gltf = await lift.assets.model(`places/${model}.glb`);
    const solids = await solidsFor(stage, lift.assets);
    // The game's own copy of three has these, and it is packed away. Take them from things it has made.
    const first = gltf.scene.getObjectByProperty('isMesh', true) as Mesh;
    first.geometry.computeBoundingBox();
    const box3 = (): Box3 => first.geometry.boundingBox!.clone().makeEmpty();
    const vector = (): Vector3 => stage.focus.clone();
    // A mown field south-west of the camp: flat, empty, and in the sun when the game starts.
    const spot = { x: -1370, z: 1650 };
    let standing: Object3D[] = [];
    w.show = (names, turn, high, close) => {
      for (const s of standing) stage.drop(s);
      standing = [];
      const box = box3();
      let count = '';
      const built = names.map((n) => {
        const b = solids.build(gltf, { only: [n], reach: { near: true, mid: true } });
        for (const h of hide) {
          const part = b.find(h);
          if (part) part.visible = false;
        }
        b.root.rotation.y = Math.PI - (turn * Math.PI) / 180;
        b.root.updateMatrixWorld(true);
        const size = box3().setFromObject(b.root);
        let triangles = 0;
        b.root.traverse((q) => {
          const index = (q as { geometry?: { index?: { count: number } } }).geometry?.index;
          triangles += (index?.count ?? 0) / 3;
        });
        count += `${count ? ' / ' : ''}${triangles}`;
        return { root: b.root, size };
      });
      const wide = Math.max(...built.map((b) => b.size.max.x - b.size.min.x)) * 1.12;
      built.forEach((b, i) => {
        const x = spot.x + (i - (built.length - 1) / 2) * wide;
        b.root.position.set(x, stage.land.terrain.height(x, spot.z), spot.z);
        stage.scene.add(b.root);
        b.root.updateMatrixWorld(true);
        box.union(box3().setFromObject(b.root));
        standing.push(b.root);
      });
      const middle = box.getCenter(vector());
      const size = box.getSize(vector());
      const lens = 34;
      const tan = Math.tan((lens * Math.PI) / 360);
      const far = (Math.max(size.y * 0.62, (size.x * 0.56) / stage.camera.aspect) / tan + size.z / 2) * close;
      lift.pose = (camera) => {
        camera.up.set(0, 1, 0);
        // Looking north: the low sun comes from the right.
        camera.position.set(middle.x, middle.y + far * high, middle.z + far);
        stage.focus.copy(middle);
        camera.lookAt(middle);
        camera.fov = lens;
        camera.updateProjectionMatrix();
      };
      lift.frame(50);
      stage.post.cut();
      lift.frame(17);
      return count;
    };
    await w.settle(clouds);
    return gltf.scene.children.map((c) => c.name);
  },
  { model, clouds: o.clouds, hide: o.hide.split(',').filter(Boolean) },
);
const groups = new Map<string, string[]>();
for (const p of parts) {
  if (p.endsWith('-glass')) continue;
  const name = p.replace(/-(near|mid|far)$/, '');
  if (only.length > 0 && !only.some((n) => name.startsWith(n))) continue;
  groups.set(name, [...(groups.get(name) ?? []), p]);
}
if (groups.size === 0) throw new Error(`Nothing is called that. There is: ${parts.join(', ')}`);
const pictures: { name: string; picture: Buffer }[] = [];
for (const [name, names] of groups) {
  const count = await g.page.evaluate(
    ({ names, turn, high, close }) => (window as unknown as Tool).show!(names, turn, high, close),
    { names, turn: Number(o.turn), high: Number(o.high), close: Number(o.close) },
  );
  pictures.push({ name: `${name}  ${count}`, picture: await g.page.screenshot({ type: 'png' }) });
  console.log(`${name}: ${count} triangles`);
}
const out = await folder(o.out);
const columns = Math.min(Number(o.columns), pictures.length);
const label = (text: string): Buffer =>
  Buffer.from(
    `<svg width="${width}" height="24"><rect width="100%" height="100%" fill="#1b1d1a"/>` +
      `<text x="8" y="17" font-family="sans-serif" font-size="14" fill="#e8e4d8">${text}</text></svg>`,
  );
await sharp({
  create: {
    width: columns * width,
    height: Math.ceil(pictures.length / columns) * (height + 24),
    channels: 3,
    background: '#1b1d1a',
  },
})
  .composite(
    pictures.flatMap(({ name, picture }, i) => {
      const left = (i % columns) * width;
      const top = Math.floor(i / columns) * (height + 24);
      return [
        { input: label(name), left, top },
        { input: picture, left, top: top + 24 },
      ];
    }),
  )
  .jpeg({ quality: 90 })
  .toFile(`${out}/${model}.jpg`);
console.log(`${out}/${model}.jpg`);
const errors = g.errors.filter((e) => !e.includes('GL Driver Message'));
for (const e of errors.slice(0, 8)) console.log(`page: ${e.slice(0, 1500)}`);
await g.close();
process.exitCode = errors.length > 0 ? 1 : 0;
