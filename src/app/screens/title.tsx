import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { silent } from '#audio/state.ts';
import { say, t } from '#text/text.ts';
import { device } from '#ui/device.ts';
import { Item, Legend, Menu } from '#ui/menu.tsx';
import { PauseItems } from '#ui/root.tsx';
import { openDialog } from '#ui/screens.ts';
import { dayAndTime } from '#ui/units.ts';
import { free, latest, numberOf, type Kept, type Slot } from '../games.ts';

/** What the menus can do with the game. */
export interface Actions {
  /** Goes on with a saved game. */
  readonly play: (game: Kept) => void;
  /** Begins one from the beginning, which will be saved there. */
  readonly start: (slot: Slot) => void;
  readonly toTitle: () => void;
}

/** The saved games. */
export const games = signal<readonly Kept[]>([]);
export const savesWork = signal(true);

/** One of them in a list: which it is, how far it has got, and when it was played. */
const Game = ({ of, onPick }: { of: Kept; onPick: () => void }): JSX.Element => (
  <Item onPick={onPick} value={dayAndTime(of.when)}>
    {t('ui.game', { number: numberOf(of.slot) })}
    <small class="about">
      {(of.about ?? []).map(({ id, values }) => (
        <span key={id}>{say(id, values)}</span>
      ))}
    </small>
  </Item>
);

export const titleScreen = (act: Actions) => (): JSX.Element => {
  const last = latest(games.value);
  const room = free(games.value);
  return (
    <div class="title">
      <h1>{t('ui.name')}</h1>
      <p class="lede">{t('ui.lede')}</p>
      <Menu class="menu" label={t('ui.name')}>
        {last && (
          <Item first onPick={() => act.play(last)}>
            {t('ui.continue')}
          </Item>
        )}
        {games.value.length > 1 && <Item onPick={() => openDialog('games')}>{t('ui.games')}</Item>}
        <Item first={!last} onPick={() => (room ? act.start(room) : openDialog('new'))}>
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
};

/** All that are kept, to go on with any of them. */
export const otherGames = (act: Actions, close: () => void) => (): JSX.Element => (
  <Menu class="panel games" onBack={close} label={t('ui.games')}>
    <h2>{t('ui.games')}</h2>
    {games.value.map((g) => (
      <Game
        key={g.slot}
        of={g}
        onPick={() => {
          close();
          act.play(g);
        }}
      />
    ))}
    <Item onPick={close} class="last">
      {t('ui.back')}
    </Item>
  </Menu>
);

/** Asked only when there is no room left: which of them makes way for the new one. */
export const newGame = (act: Actions, close: () => void) => (): JSX.Element => (
  <Menu class="panel games" onBack={close} label={t('ui.new')}>
    <h2>
      {t('ui.new')}
      <small>{t('ui.new.sure')}</small>
    </h2>
    {games.value.map((g) => (
      <Game
        key={g.slot}
        of={g}
        onPick={() => {
          close();
          act.start(g.slot);
        }}
      />
    ))}
    <Item first onPick={close} class="last">
      {t('ui.back')}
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
    <PauseItems />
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
