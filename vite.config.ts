import { execSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The commit this build came from, shown on the title screen and in saves. */
const commit = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
})();

const plugins = (mode: string): Plugin[] => (mode === 'single' ? [viteSingleFile() as Plugin] : []);

/**
 * `vite build` makes dist/, a folder any web server can host. `vite build --mode single` makes dist-single/, one HTML
 * file with everything inside, for passing around.
 */
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: false,
  plugins: plugins(mode),
  define: { __COMMIT__: JSON.stringify(commit) },
  build: {
    target: 'es2023',
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    assetsInlineLimit: mode === 'single' ? Number.MAX_SAFE_INTEGER : 0,
    // Rapier carries its WebAssembly inside its script, so one large chunk is expected.
    chunkSizeWarningLimit: 4000,
    sourcemap: mode !== 'single',
  },
  server: { host: true, port: 5173 },
}));
