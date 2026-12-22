import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import type { SaveData } from '#kernel/index.ts';
import { silent } from '#audio/state.ts';
import { t } from '#text/text.ts';
import { device } from '#ui/device.ts';
import { Item, Legend, Menu } from '#ui/menu.tsx';
import { openDialog } from '#ui/screens.ts';

/** What the menus can do with the game. */
export interface Actions {
  readonly play: (save?: SaveData) => void;
  readonly toTitle: () => void;
  readonly dropJob: () => void;
  readonly hasJob: () => boolean;
}

/** The saved game, if there is one. */
export const saved = signal<SaveData | undefined>(undefined);
export const savesWork = signal(true);

export const titleScreen = (act: Actions) => (): JSX.Element => (
  <div class="title">
    <h1>{t('ui.name')}</h1>
    <p class="lede">{t('ui.lede')}</p>
    <Menu class="menu" label={t('ui.name')}>
      {saved.value && (
        <Item first onPick={() => act.play(saved.value)}>
          {t('ui.continue')}
        </Item>
      )}
      <Item first={!saved.value} onPick={() => (saved.value ? openDialog('new') : act.play())}>
        {t('ui.new')}
      </Item>
      <Item onPick={() => openDialog('options')}>{t('ui.options')}</Item>
      <Item onPick={() => openDialog('controls')}>{t('ui.controls')}</Item>
    </Menu>
    <div class="build">
      {silent.value && device.value === 'pad' && <div class="silent">{t('ui.silent')}</div>}
      {!savesWork.value && <div>{t('ui.saved.no')}</div>}
      {__COMMIT__}
    </div>
  </div>
);

export const newGame = (act: Actions, close: () => void) => (): JSX.Element => (
  <Menu class="panel" onBack={close} label={t('ui.new')}>
    <h2>{t('ui.new')}</h2>
    <p>{t('ui.new.sure')}</p>
    <Item first onPick={close}>
      {t('ui.back')}
    </Item>
    <Item
      onPick={() => {
        close();
        act.play();
      }}
    >
      {t('ui.yes')}
    </Item>
  </Menu>
);

export const pauseMenu = (act: Actions, close: () => void) => (): JSX.Element => (
  <Menu class="panel pause" onBack={close} label={t('ui.paused')}>
    <h2>{t('ui.paused')}</h2>
    <Item first onPick={close}>
      {t('ui.resume')}
    </Item>
    <Item onPick={() => openDialog('options', true)}>{t('ui.options')}</Item>
    <Item onPick={() => openDialog('controls', true)}>{t('ui.controls')}</Item>
    {act.hasJob() && (
      <Item
        onPick={() => {
          act.dropJob();
          close();
        }}
      >
        {t('ui.drop')}
      </Item>
    )}
    <Item
      onPick={() => {
        close();
        act.toTitle();
      }}
    >
      {t('ui.quit')}
    </Item>
    <Legend
      items={[
        ['confirm', 'ui.select'],
        ['back', 'ui.resume'],
      ]}
    />
  </Menu>
);
