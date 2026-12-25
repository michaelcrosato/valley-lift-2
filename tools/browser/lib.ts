/** Opens the real game in a real browser, for the tools beside this file. */
import { mkdir } from 'node:fs/promises';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer, preview } from 'vite';
import type * as Hover from '#app/debug/hover.ts';
import type * as Story from '#app/debug/story.ts';
import type { Game } from '#app/game.ts';
import type { Clock } from '#features/clock/api.ts';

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

/** Places that are hard to draw in different ways. Eye and target, as the camera behind a helicopter would have them. */
export const VIEWS: Record<string, readonly number[]> = {
  camp: [-872, 65.5, 1096, -880, 63.5, 1080],
  cruise: [-640, 118, 640, -560, 108, 470],
  river: [-330, 84, 150, -255, 80, 105],
  sorrel: [1070, 116, -830, 1110, 104, -900],
  wood: [-815, 68, 1245, -740, 70, 1275],
};

interface Server {
  readonly url: string;
  close(): Promise<void>;
}

/** Vite moves on to the next port if this one is taken, even by something that started at the same moment. */
const FIRST_PORT = 5300;

const start = async (built: boolean): Promise<Server> => {
  if (built) {
    const s = await preview({ preview: { port: FIRST_PORT, host: '127.0.0.1' }, logLevel: 'warn' });
    return { url: s.resolvedUrls!.local[0]!, close: () => s.close() };
  }
  const s = await createServer({
    server: { port: FIRST_PORT, host: '127.0.0.1', hmr: false, watch: null },
    logLevel: 'warn',
  });
  await s.listen();
  return { url: s.resolvedUrls!.local[0]!, close: () => s.close() };
};

/** Lets the hours go by in the game, without a picture, until it is this time of the day: 17.5 is half past five. */
export const passTo = (page: Page, hour: number): Promise<void> =>
  page.evaluate((until) => {
    const { lift } = window as unknown as { lift: Game };
    lift.sim.send('clock:pass', { until });
    const { drawing } = lift.stage;
    lift.stage.drawing = false;
    lift.frame(50);
    lift.stage.drawing = drawing;
  }, hour);

/** The first jobs, in the order they are done in. */
const TOLD = ['emil.radio', 'sorrel.flour', 'sorrel.pump'];
/**
 * Puts a new game where the story has got to after so many jobs, at this hour. After three Sorrel has its radio, its pump
 * and its clock. Not in the finished build: that has no files to ask.
 */
export const tellStory = (page: Page, hour: number, jobs = TOLD.length): Promise<void> =>
  page.evaluate(
    async ({ hour, done }) => {
      const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
      const { storySoFar } = (await load('/src/app/debug/story.ts')) as typeof Story;
      const { sim, stage } = (window as unknown as { lift: Game }).lift;
      storySoFar(sim, hour, done);
      const { drawing } = stage;
      stage.drawing = false;
      (window as unknown as { lift: Game }).lift.frame(50);
      stage.drawing = drawing;
    },
    { hour, done: TOLD.slice(0, jobs) },
  );

/** The weather somebody wants to see, as they typed it. */
export interface Weather {
  /** `none` for a dry day, or how hard, 0 to 1, and perhaps where: `0.9,-880,1080`. */
  readonly rain?: string | undefined;
  /** Where it rains otherwise. Without that it is where the camera looks. */
  readonly spot?: readonly unknown[] | undefined;
  /** How many metres of fog lie over the river, 0 for none. */
  readonly fog?: string | undefined;
}

/** Hangs a load on the hook of the helicopter, by its name in LOADS. Nothing without a name. */
export const slingOn = async (page: Page, kind: string | undefined): Promise<void> => {
  if (!kind) return;
  await page.evaluate(async (kind) => {
    const path = '/src/app/debug/hover.ts';
    const { slingOn } = (await import(/* @vite-ignore */ path)) as typeof Hover;
    slingOn((window as unknown as { lift: Game }).lift.sim, kind);
  }, kind);
};

/** Makes that weather, at the hour it is now. The land is as wet as it would be by then. */
export const makeWeather = async (page: Page, { rain, fog, spot }: Weather): Promise<void> => {
  if ((rain ?? fog) === undefined) return;
  await page.evaluate(
    ({ rain, fog }) => {
      const { lift } = window as unknown as { lift: Game };
      const { sim, stage } = lift;
      if (rain !== undefined) sim.send('showers:none', { none: true });
      if (rain !== undefined && rain !== 'none') {
        const [hard = 0.9, x = stage.focus.x, z = stage.focus.z] = rain.split(',').map(Number);
        // The finished build has no files to ask for the state by its name.
        const { hours, since } = sim.world.state({ id: 'clock' } as unknown as typeof Clock);
        const now = hours + (sim.world.time - since) / 180;
        const [vx, vz, before] = [4.1, -2.9, 0.35];
        const gone = before * 180;
        const at = { x: x - vx * gone, z: z - vz * gone, vx, vz };
        sim.send('showers:add', { from: now - before, lasts: 1.2, ...at, wide: 1000, hard });
      }
      if (fog !== undefined) sim.send('fog:hold', { deep: Number(fog) });
      const { drawing } = stage;
      stage.drawing = false;
      for (let i = 0; i < 24; i++) lift.frame(17);
      stage.drawing = drawing;
    },
    { rain: spot && rain && /^[\d.]+$/.test(rain) ? [rain, ...spot].join(',') : rain, fog },
  );
};

/** Browsers opened side by side share one server, which goes away with the last of them. */
const running = new Map<boolean, { users: number; readonly server: Promise<Server> }>();

const serve = async (built: boolean): Promise<Server> => {
  let r = running.get(built);
  if (!r) running.set(built, (r = { users: 0, server: start(built) }));
  r.users++;
  const server = await r.server;
  return {
    url: server.url,
    async close() {
      if (--r.users > 0) return;
      running.delete(built);
      await server.close();
    },
  };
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
  const close = async (): Promise<void> => {
    await browser.close();
    await server.close();
  };
  await page.goto(url);
  await page.waitForFunction(() => document.body.dataset.ready ?? document.body.dataset.failed, null, {
    timeout: 200_000,
  });
  if (await page.evaluate(() => document.body.dataset.ready === undefined)) {
    await close();
    throw new Error(`The game did not start.\n${errors.join('\n')}`);
  }
  return { page, url, errors, close };
};

export const folder = async (path: string): Promise<string> => {
  await mkdir(path, { recursive: true });
  return path;
};

const AXES = ['pitch', 'roll', 'yaw', 'climb'] as const;
type Axis = (typeof AXES)[number];
/** What the hands do, and for how many seconds. */
export interface Move {
  readonly stick: Readonly<Record<Axis, number>>;
  readonly seconds: number;
}

/** Reads a flight plan: `roll=1,pitch=0.4 3; climb=-1 2` is three seconds of one thing and two of another. */
export const planOf = (text: string): Move[] =>
  text
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const words = s.split(/\s+/);
      const stick = { pitch: 0, roll: 0, yaw: 0, climb: 0 };
      if (words.length > 1)
        for (const part of words[0]!.split(',')) {
          const [axis = '', to = ''] = part.split('=');
          if (!AXES.includes(axis as Axis)) throw new Error(`No axis is called ${axis}`);
          stick[axis as Axis] = Number(to);
        }
      return { stick, seconds: Number(words.at(-1)) };
    });
