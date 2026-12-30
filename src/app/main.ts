import { effect } from '@preact/signals';
import type { SimFeature } from '#kernel/index.ts';
import type { AudioFeature } from '#audio/feature.ts';
import { Sound } from '#audio/host.ts';
import type { ControlFeature } from '#input/feature.ts';
import { Input } from '#input/input.ts';
import type { TextTable } from '#text/messages.ts';
import { addText, guessLanguage, setLanguage } from '#text/text.ts';
import type { UiFeature } from '#ui/feature.ts';
import { Root } from '#ui/root.tsx';
import { closeDialog, openDialog, screen } from '#ui/screens.ts';
import { loaded, trouble } from '#ui/screens/loading.tsx';
import { Controls, Options } from '#ui/screens/options.tsx';
import { OWN, ownScreen } from '#ui/screens/own.tsx';
import { ownButtons, ownKeys, settings } from '#ui/settings.ts';
import type { ViewFeature } from '#view/feature.ts';
import { QUALITY, type Quality } from '#view/quality.ts';
import { Game } from './game.ts';
import { guessQuality } from './governor.ts';
import type { Kept, Slot } from './games.ts';
import { Saves } from './saves.ts';
import {
  games,
  newGame,
  otherGames,
  pauseMenu,
  savesWork,
  titleScreen,
  type Actions,
} from './screens/title.tsx';

// A feature is a folder. These find its parts by file name, so nothing here changes when one is added.
const pick = <T>(found: Record<string, { default: T }>): T[] => Object.values(found).map((m) => m.default);
const sims = pick(import.meta.glob<{ default: SimFeature }>('../features/*/sim.ts', { eager: true }));
const views = pick(import.meta.glob<{ default: ViewFeature }>('../features/*/view.ts', { eager: true }));
const controls = pick(
  import.meta.glob<{ default: ControlFeature }>('../features/*/controls.ts', { eager: true }),
);
const screens = pick(import.meta.glob<{ default: UiFeature }>('../features/*/ui.tsx', { eager: true }));
const sounds = pick(import.meta.glob<{ default: AudioFeature }>('../features/*/audio.ts', { eager: true }));
const texts = pick(
  import.meta.glob<{ default: TextTable }>(['../features/*/text.ts', '../ui/text.ts'], { eager: true }),
);

/** The graphics driver's name, asked for before the real picture is made. Undefined when there is no WebGL 2. */
const driver = (): string | undefined => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return undefined;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
};

const chosenQuality = (asked: string | null, card: string): Quality => {
  const want = asked ?? settings.quality.value;
  return want in QUALITY ? QUALITY[want as Quality['id']] : QUALITY[guessQuality(card)];
};

/** For tools and tests, which wait for one of the two. */
const done = (how: 'ready' | 'failed'): void => {
  document.body.dataset[how] = 'yes';
};

/**
 * What the address can ask for, mostly for tools and tests:
 *   ?play           skip the title    ?quality=low|medium|high|ultra
 *   ?lang=en-XA     a language, or the made-up one that shows text that does not fit
 *   ?debug          window.lift is the game    ?held  time stands still until lift.frame(ms) is called
 */
const boot = async (): Promise<void> => {
  const query = new URLSearchParams(location.search);
  for (const t of texts) addText(t);
  await setLanguage(query.get('lang') ?? (settings.language.value || guessLanguage(navigator.languages)));

  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const input = new Input(canvas);
  effect(() => {
    input.rumbles = settings.rumble.value;
    input.keys = ownKeys.value;
    input.buttons = ownButtons.value;
    input.swapped = settings.swapSticks.value;
  });
  const act: Actions = {
    play: (game) => void begin(game.slot, game),
    start: (slot) => void begin(slot),
    toTitle: () => void leave(),
  };
  const root = new Root({
    element: document.querySelector<HTMLElement>('#ui')!,
    input,
    title: titleScreen(act),
    dialogs: {
      options: Options,
      controls: Controls,
      [OWN]: ownScreen(input),
      games: otherGames(act, () => closeDialog('games')),
      new: newGame(act, () => closeDialog('new')),
      pause: pauseMenu(act, () => closeDialog('pause')),
    },
  });

  const card = driver();
  if (card === undefined) {
    trouble.value = 'webgl';
    done('failed');
    return;
  }
  const saves = new Saves();
  await saves.open();
  savesWork.value = saves.works;
  const look = async (): Promise<void> => {
    games.value = await saves.all();
  };

  const game = new Game({
    canvas,
    quality: chosenQuality(query.get('quality'), card),
    input,
    saves,
    sims,
    views,
    controls,
    progress: (share) => (loaded.value = share),
  });
  if (query.has('debug'))
    Object.assign(window, {
      lift: game,
      autopilot: async () => {
        const { Autopilot, byInput } = await import('./debug/autopilot.ts');
        return new Autopilot(byInput(game));
      },
      settle: async (clouds?: boolean) => (await import('./debug/settle.ts')).settle(game, clouds),
    });

  const begin = async (slot: Slot, kept?: Kept): Promise<void> => {
    await game.restart(kept?.data);
    game.slot = slot;
    screen.value = 'play';
  };
  const leave = async (): Promise<void> => {
    await game.save();
    await look();
    screen.value = 'title';
    // The camp in the morning, whatever happened to the outfit since.
    await game.restart();
  };

  await look();
  const sound = new Sound(sounds, {
    get stage() {
      return game.stage;
    },
    get sim() {
      return game.sim;
    },
  });
  await Promise.all([game.load(), sound.make()]);
  game.audio = sound;
  sound.wait();
  root.add(screens, {
    stage: game.stage,
    input,
    get sim() {
      return game.sim;
    },
  });
  game.ui = root;
  screen.value = query.has('play') ? 'play' : 'title';
  game.held = query.has('held');
  game.run();

  const pause = (): void => {
    if (screen.value === 'play' && !game.held) openDialog('pause', true);
  };
  document.addEventListener('visibilitychange', () => document.hidden && pause());
  // Batteries run out. Do not let the Heron fly on without hands.
  addEventListener('gamepaddisconnected', () => input.device === 'pad' && pause());
  done('ready');
};

boot().catch((e: unknown) => {
  console.error(e);
  trouble.value = 'other';
  done('failed');
});
