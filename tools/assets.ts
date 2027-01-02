/**
 * Makes every model, picture and map in assets/built from the scripts in assets/. Only needed after changing one of
 * those scripts, because the results are in the repo.
 *
 *   npm run assets                    everything, about half an hour on four cores
 *   npm run assets -- heron sorrel    only these
 *
 * The art is made with Blender. This fetches the right version once, checks it, and keeps it in ~/.cache/valley-lift.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { availableParallelism, homedir } from 'node:os';
import { join } from 'node:path';

const VERSION = '5.2.6';
const SHA256 = 'cb46b4a3f2cb033e4a1813d024ca5b184bd8738194e5aca8e6d313cd8a4cde4e';
const root = join(import.meta.dirname, '..');

interface Step {
  readonly name: string;
  /** Blender script and what to pass it. The folder for its results comes first. */
  readonly script?: string;
  readonly args?: readonly string[];
  readonly node?: string;
  /** Script that works on the packed results. */
  readonly after?: string;
  /** Folder in assets/built. */
  readonly into?: string;
  /** Keeps every core busy by itself. */
  readonly heavy?: boolean;
}
const scripts = (folder: string): string[] =>
  readdirSync(join(root, 'assets', folder))
    .filter((f) => f.endsWith('.py'))
    .map((f) => f.slice(0, -3));
/** Every script in assets/places is one model. See assets/blender/model.py. */
const places = scripts('places').map((name): Step => ({
  name,
  script: 'blender/model.py',
  args: [name],
  into: 'places',
}));
/** And every one in assets/people/cast is somebody, in all their clothes. See assets/people/figure.py. */
const people = scripts('people/cast').map((name): Step => ({
  name,
  script: 'people/figure.py',
  args: [name],
  into: 'people',
}));
const STEPS: readonly Step[] = [
  { name: 'terrain', node: 'assets/terrain/build.ts' },
  { name: 'surfaces', script: 'surfaces/surfaces.py', args: ['512'], into: 'surfaces' },
  { name: 'heron-shape', script: 'heron/heron.py', args: ['2048', 'shape'], into: 'heron' },
  { name: 'heron-paint', script: 'heron/heron.py', args: ['2048', 'paint'], into: 'heron' },
  ...places,
  ...people,
  { name: 'ground', script: 'ground/ground.py', args: ['1024'], into: 'ground', heavy: true },
  { name: 'trees', script: 'trees/trees.py', into: 'trees', heavy: true, after: 'assets/trees/outline.ts' },
];

const blender = async (): Promise<string> => {
  if (process.env.BLENDER) return process.env.BLENDER;
  const cache = join(homedir(), '.cache', 'valley-lift');
  const name = `blender-${VERSION}-linux-x64`;
  const program = join(cache, name, 'blender');
  if (existsSync(program)) return program;
  if (process.platform !== 'linux' || process.arch !== 'x64')
    throw new Error(`Install Blender ${VERSION} and set BLENDER to its program file.`);
  await mkdir(cache, { recursive: true });
  const file = join(cache, `${name}.tar.xz`);
  if (!existsSync(file)) {
    console.log(`fetching Blender ${VERSION}, about 370 MB`);
    const url = `https://download.blender.org/release/Blender${VERSION.split('.').slice(0, 2).join('.')}/${name}.tar.xz`;
    execFileSync('curl', ['-fL', '--retry', '3', '-o', file, url], { stdio: 'inherit' });
  }
  const hash = createHash('sha256');
  for await (const part of createReadStream(file)) hash.update(part as Buffer);
  if (hash.digest('hex') !== SHA256)
    throw new Error(`${file} is not the file it should be. Delete it and try again.`);
  execFileSync('tar', ['-xJf', file, '-C', cache]);
  return program;
};

const run = (command: string, args: readonly string[]): Promise<string> =>
  new Promise((done, fail) => {
    const child = spawn(command, args, { cwd: root });
    let text = '';
    child.stdout.on('data', (d: Buffer) => (text += d.toString()));
    child.stderr.on('data', (d: Buffer) => (text += d.toString()));
    child.on('error', fail);
    child.on('close', (code) => {
      // Blender ends well even when its script did not.
      if (code === 0 && !text.includes('Traceback (most recent call last)')) done(text);
      else fail(new Error(text.trim().split('\n').slice(-30).join('\n')));
    });
  });

const wanted = process.argv.slice(2);
const steps = STEPS.filter((s) => wanted.length === 0 || wanted.some((w) => s.name === w || s.into === w));
if (steps.length === 0)
  throw new Error(`Nothing is called that. There is: ${STEPS.map((s) => s.name).join(', ')}`);
const program = steps.some((s) => s.script) ? await blender() : '';

const make = async (s: Step): Promise<void> => {
  const from = performance.now();
  if (s.node) await run(process.execPath, [s.node]);
  else {
    const out = join(root, 'out', 'assets', s.name);
    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });
    const two = s.into === 'heron' || s.into === 'trees' ? [out] : [];
    await run(program, [
      '-b',
      '--factory-startup',
      '-P',
      `assets/${s.script}`,
      '--',
      out,
      ...two,
      ...(s.args ?? []),
    ]);
    await run(process.execPath, ['assets/pack.ts', out, s.into!]);
    if (s.after) await run(process.execPath, [s.after]);
  }
  console.log(`${s.name}: ${((performance.now() - from) / 1000).toFixed(0)} s`);
};

// Light steps side by side, then the ones that fill the machine one at a time.
const light = steps.filter((s) => !s.heavy);
await Promise.all(
  Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    for (let s = light.shift(); s; s = light.shift()) await make(s);
  }),
);
for (const s of steps.filter((s) => s.heavy)) await make(s);
