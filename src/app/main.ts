import type { SimFeature } from '#kernel/index.ts';
import type { ControlFeature } from '#input/feature.ts';
import { Input } from '#input/input.ts';
import { screen } from '#ui/screens.ts';
import { settings } from '#ui/settings.ts';
import type { ViewFeature } from '#view/feature.ts';
import { QUALITY, type Quality } from '#view/quality.ts';
import { Game } from './game.ts';
import { guessQuality } from './governor.ts';
import { Saves } from './saves.ts';

// A feature is a folder. These find its parts by file name, so nothing here changes when one is added.
const pick = <T>(found: Record<string, { default: T }>): T[] => Object.values(found).map((m) => m.default);
const sims = pick(import.meta.glob<{ default: SimFeature }>('../features/*/sim.ts', { eager: true }));
const views = pick(import.meta.glob<{ default: ViewFeature }>('../features/*/view.ts', { eager: true }));
const controls = pick(
  import.meta.glob<{ default: ControlFeature }>('../features/*/controls.ts', { eager: true }),
);

/** The graphics driver's name, asked for before the real picture is made. */
const driver = (): string => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return '';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
};

const chosenQuality = (asked: string | null): Quality => {
  const want = asked ?? settings.quality.value;
  return want in QUALITY ? QUALITY[want as Quality['id']] : QUALITY[guessQuality(driver())];
};

const boot = async (): Promise<void> => {
  const query = new URLSearchParams(location.search);
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const saves = new Saves();
  await saves.open();
  const game = new Game({
    canvas,
    quality: chosenQuality(query.get('quality')),
    input: new Input(canvas),
    saves,
    sims,
    views,
    controls,
    progress: () => undefined,
  });
  if (query.has('debug')) Object.assign(window, { lift: game });
  await game.load();
  screen.value = 'play';
  game.held = query.has('held');
  game.run();
  document.body.dataset.ready = 'yes';
};

void boot();
