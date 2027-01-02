/**
 * Runs every check that does not need a browser, side by side, and says what failed.
 *
 *   npm run check             types, lint, format, unit tests, build
 *   npm run check -- --quick  leaves out the build
 *   npm run check -- --still  leaves out the unit tests, which GitHub runs on machines of their own
 */
import { spawn } from 'node:child_process';

const quick = process.argv.includes('--quick');
const still = process.argv.includes('--still');

const jobs: [name: string, command: string, args: string[]][] = [
  ['types: simulation', 'tsc', ['-p', 'tsconfig.sim.json']],
  ['types: game', 'tsc', ['-p', 'tsconfig.app.json']],
  ['types: tools and tests', 'tsc', ['-p', 'tsconfig.node.json']],
  [
    'lint',
    'eslint',
    ['.', '--max-warnings', '0', '--cache', '--cache-location', 'node_modules/.cache/eslint'],
  ],
  ['format', 'prettier', ['--check', '.', '--log-level', 'warn', '--cache']],
];
if (!still) jobs.push(['unit tests', 'vitest', ['run', '--reporter=dot']]);
if (!quick) jobs.push(['build', 'vite', ['build', '--logLevel', 'warn']]);

const run = ([name, command, args]: (typeof jobs)[number]) =>
  new Promise<{ name: string; ok: boolean; seconds: number; output: string }>((resolve) => {
    const from = performance.now();
    const child = spawn('npx', ['--no-install', command, ...args], {
      env: { ...process.env, FORCE_COLOR: '1' },
    });
    let output = '';
    child.stdout.on('data', (d: Buffer) => (output += d.toString()));
    child.stderr.on('data', (d: Buffer) => (output += d.toString()));
    child.on('close', (code) => {
      const seconds = (performance.now() - from) / 1000;
      console.log(`${code === 0 ? 'pass' : 'FAIL'}  ${name} (${seconds.toFixed(1)} s)`);
      resolve({ name, ok: code === 0, seconds, output });
    });
  });

const results = await Promise.all(jobs.map(run));
const failed = results.filter((r) => !r.ok);
for (const f of failed) console.log(`\n---- ${f.name}\n${f.output.trim()}`);
console.log(failed.length === 0 ? '\nEverything passed.' : `\n${failed.length} of ${results.length} failed.`);
process.exit(failed.length === 0 ? 0 : 1);
