import { effect, signal } from '@preact/signals';
import { render, type ComponentType, type JSX } from 'preact';
import type { Input } from '#input/input.ts';
import type { GameEvent, World } from '#kernel/index.ts';
import { direction, language } from '#text/text.ts';
import type { Frame } from '#view/feature.ts';
import { aside, closeUp } from './aside.ts';
import { device, watchDevice } from './device.ts';
import { SLOTS, type Slot, type UiContext, type UiFeature, type UiPart } from './feature.ts';
import type { Told, UiHost } from './host.ts';
import { steerMenu } from './menu.tsx';
import { Meter } from './meter.tsx';
import { measureRoom, narrow } from './room.ts';
import { inMenu, openDialog, screen, topDialog } from './screens.ts';
import { settings } from './settings.ts';
import { LoadingScreen } from './screens/loading.tsx';
import { Touch } from './touch.tsx';
import './fonts.css';
import './ui.css';

export interface RootOptions {
  readonly element: HTMLElement;
  readonly input: Input;
  /** Menus that belong to the game as a whole and not to a feature. */
  readonly dialogs: Readonly<Record<string, ComponentType>>;
  readonly title: ComponentType;
}

const parts = signal<readonly UiPart[]>([]);
/** These share the middle of the bottom edge, one above the other. */
const FOOT: readonly Slot[] = ['hints', 'radio'];
/** Slots with a place of their own. The rest lie side by side in the page and are put in place by the style sheet. */
const ELSEWHERE: readonly Slot[] = [...FOOT, 'buttons'];

const Fill = ({ slot }: { slot: Slot }): JSX.Element => (
  <div class={`slot ${slot}`}>
    {parts.value.map((p, i) => {
      const View = p.slots?.[slot];
      return View ? <View key={i} /> : null;
    })}
  </div>
);

/** What the features add to the pause menu. */
export const PauseItems = (): JSX.Element => (
  <>
    {parts.value.map((p, i) => {
      const View = p.pause;
      return View ? <View key={i} /> : null;
    })}
  </>
);

const Dialog = ({ own }: { own: RootOptions['dialogs'] }): JSX.Element | null => {
  const id = topDialog.value;
  if (id === undefined || screen.value === 'loading') return null;
  const View = own[id] ?? parts.value.find((p) => p.dialogs?.[id])?.dialogs?.[id];
  return View ? (
    <div class="dialog" key={id}>
      <View />
    </div>
  ) : null;
};

const Screen = ({ o }: { o: RootOptions }): JSX.Element => {
  const at = screen.value;
  const Title = o.title;
  return (
    <>
      {at === 'play' && (
        <div class={inMenu.value ? 'hud behind' : 'hud'}>
          {SLOTS.filter((s) => !ELSEWHERE.includes(s)).map((s) => (
            <Fill key={s} slot={s} />
          ))}
          <div class="foot">
            {FOOT.map((s) => (
              <Fill key={s} slot={s} />
            ))}
          </div>
        </div>
      )}
      <Touch input={o.input}>
        <Fill slot="buttons" />
      </Touch>
      {at === 'title' && topDialog.value === undefined && <Title />}
      <Dialog own={o.dialogs} />
      {at === 'loading' ? <LoadingScreen /> : <Meter />}
    </>
  );
};

/** Puts the screens on the page and hands frames and events to the features' parts. */
export class Root implements UiHost {
  readonly #made: UiPart[] = [];

  constructor(o: RootOptions) {
    watchDevice(o.input);
    render(<Screen o={o} />, o.element);
    const page = document.documentElement;
    effect(() => {
      page.lang = language.value;
      page.dir = direction.value;
      page.style.setProperty('--text', String(settings.text.value));
      page.dataset.device = device.value;
      measureRoom();
    });
    addEventListener('resize', measureRoom);
    effect(() => void (page.dataset.room = narrow.value ? 'narrow' : 'wide'));
    effect(() => page.style.setProperty('--aside', `${(aside.value * 100).toFixed(2)}vw`));
    effect(() => void page.toggleAttribute('data-close-up', closeUp.value));
  }

  add(features: readonly UiFeature[], ctx: UiContext): void {
    for (const f of [...features].sort((a, b) => (a.order ?? 50) - (b.order ?? 50)))
      this.#made.push(f.create(ctx));
    parts.value = [...this.#made];
  }

  input(i: Input): void {
    if (i.menu) steerMenu(i);
    else if (i.take('pause')) openDialog('pause', true);
  }
  frame(f: Frame): void {
    for (const p of this.#made) p.frame?.(f);
  }
  event(e: GameEvent): void {
    for (const p of this.#made) p.event?.(e);
  }
  about(world: World): readonly Told[] {
    return this.#made.flatMap((p) => p.about?.(world) ?? []);
  }
  reset(): void {
    for (const p of this.#made) p.reset?.();
  }
}
