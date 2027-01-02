/**
 * Puts the finished build into out/page/, ready to be published as a page that only its owner can open.
 *
 *   npm run page
 *
 * The same game as in dist/, without the source maps, and with the words such a page is found by. CLAUDE.md says where
 * it goes from there.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';

/** The owner has a page of the first version too, which is called Valley Lift. */
const NAME = 'Valley Lift 2';
/** What the page is, for whoever looks for it. No names of people, and nothing the page does not show. */
const SEARCH =
  'A helicopter game played in the browser. The player flies an old helicopter through a mountain valley in autumn, ' +
  'takes a job over the radio, loads it, lands it in a small town and gets paid. A realistic 3D flight simulator with ' +
  'forests, a river gorge and a field camp, for controller, keyboard with mouse, or touch.';

// The same names every time, so that an update only has to send what has changed. tests/assets.test.ts makes sure that no
// two files want the same one.
const output = {
  entryFileNames: 'assets/[name].js',
  chunkFileNames: 'assets/[name].js',
  assetFileNames: 'assets/[name][extname]',
};
await build({
  logLevel: 'warn',
  build: { outDir: 'out/page', emptyOutDir: true, sourcemap: false, rolldownOptions: { output } },
});

const page = await readFile('out/page/index.html', 'utf8');
const found = page.replace(
  /<title>[^<]*<\/title>/,
  `<title>${NAME}</title>\n    <meta name="claude:search" content="${SEARCH}" />`,
);
if (found === page) throw new Error('index.html has no title');
await writeFile('out/page/index.html', found);
console.log('out/page is ready');
