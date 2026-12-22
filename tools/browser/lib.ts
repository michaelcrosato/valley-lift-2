/** Opens the real game in a real browser, for the tools beside this file. */
import { mkdir } from 'node:fs/promises';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer, preview } from 'vite';

export interface Opened {
  readonly page: Page;
  readonly url: string;
  /** Errors the page has logged so far. */
  readonly errors: string[];
  close(): Promise<void>;
}

export interface OpenOptions {
  readonly width?: number;
  readonly height?: number;
  readonly query?: Record<string, string>;
  /** Serve dist/ instead of the source. Build first. */
  readonly built?: boolean;
  readonly touch?: boolean;
  readonly deviceScaleFactor?: number;
}

const serve = async (built: boolean): Promise<{ url: string; close(): Promise<void> }> => {
  if (built) {
    const s = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn' });
    return { url: s.resolvedUrls!.local[0]!, close: () => s.close() };
  }
  const s = await createServer({
    server: { port: 0, host: '127.0.0.1', hmr: false, watch: null },
    logLevel: 'warn',
  });
  await s.listen();
  return { url: s.resolvedUrls!.local[0]!, close: () => s.close() };
};

export const launch = (): Promise<Browser> =>
  // Without these, a machine with no graphics card refuses WebGL instead of drawing it slowly.
  chromium.launch({
    args: [
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

export const open = async (o: OpenOptions = {}): Promise<Opened> => {
  const [server, browser] = await Promise.all([serve(o.built ?? false), launch()]);
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1280, height: o.height ?? 720 },
    deviceScaleFactor: o.deviceScaleFactor ?? 1,
    hasTouch: o.touch ?? false,
    isMobile: o.touch ?? false,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  const query = new URLSearchParams({ debug: '', ...o.query });
  const url = `${server.url}?${query.toString()}`;
  await page.goto(url);
  return {
    page,
    url,
    errors,
    async close() {
      await browser.close();
      await server.close();
    },
  };
};

export const folder = async (path: string): Promise<string> => {
  await mkdir(path, { recursive: true });
  return path;
};
