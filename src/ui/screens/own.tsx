import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { assign, KEYS_OWN, mayButton, mayKey, PAD_OWN, type KeyOwn, type PadOwn } from '#input/bindings.ts';
import type { Heard, Input } from '#input/input.ts';
import type { MessageId } from '#text/messages.ts';
import { t } from '#text/text.ts';
import { device } from '../device.ts';
import { Glyph } from '../glyph.tsx';
import { Item, Menu } from '../menu.tsx';
import { closeDialog } from '../screens.ts';
import { ownButtons, ownKeys, settings } from '../settings.ts';
import { uiSound } from '../sounds.ts';

const SAYS: Readonly<Record<KeyOwn, MessageId>> = {
  forward: 'ui.own.forward',
  backward: 'ui.own.backward',
  leanLeft: 'ui.own.leanLeft',
  leanRight: 'ui.own.leanRight',
  climb: 'ui.control.climb',
  descend: 'ui.control.descend',
  turnLeft: 'ui.own.turnLeft',
  turnRight: 'ui.own.turnRight',
  engine: 'ui.control.engine',
  view: 'ui.control.view',
  recentre: 'ui.own.recentre',
  lamp: 'ui.control.lamp',
  rest: 'ui.control.rest',
  tune: 'ui.control.tune',
  drop: 'ui.control.drop',
  job: 'ui.control.job',
  map: 'ui.control.map',
  first: 'ui.own.first',
  second: 'ui.own.second',
};
export const OWN = 'own';
const close = (): void => closeDialog(OWN);

/** Buttons that mean "leave it", while one is waited for. */
const never = (h: Heard): boolean =>
  'key' in h ? h.key === 'Escape' : h.button === 'b' || h.button === 'start';

/** Where the player gives everything a button of their own: whichever kind they have in their hands. */
export const ownScreen = (input: Input): (() => JSX.Element) => {
  const waiting = signal<KeyOwn | undefined>(undefined);
  const refused = signal(false);
  let stop: (() => void) | undefined;

  const done = (): void => {
    stop?.();
    stop = undefined;
    waiting.value = undefined;
    refused.value = false;
  };
  const ask = (what: KeyOwn): void => {
    done();
    waiting.value = what;
    const pad = device.peek() === 'pad';
    stop = input.listen((h) => {
      if (never(h)) {
        done();
        uiSound('no');
      } else if (pad && 'button' in h && mayButton(h.button)) {
        settings.buttons.value = assign(ownButtons.peek(), what as PadOwn, h.button);
        done();
        uiSound('yes');
      } else if (!pad && 'key' in h && mayKey(h.key)) {
        settings.keys.value = assign(ownKeys.peek(), what, h.key);
        done();
        uiSound('yes');
      } else if ('button' in h === pad) {
        refused.value = true;
        uiSound('no');
      }
    });
  };

  const Own = (): JSX.Element => {
    // Whoever leaves with the mouse is not waited for either.
    useEffect(() => done, []);
    const pad = device.value === 'pad';
    const things: readonly KeyOwn[] = pad ? PAD_OWN : KEYS_OWN;
    const half = Math.ceil(things.length / 2);
    const line = (of: KeyOwn): JSX.Element => (
      <Item
        key={of}
        first={of === things[0]}
        onPick={() => ask(of)}
        value={
          waiting.value === of ? (
            <em class="waits">{t(pad ? 'ui.own.press.button' : 'ui.own.press.key')}</em>
          ) : (
            <Glyph name={of} />
          )
        }
      >
        {t(SAYS[of])}
      </Item>
    );
    return (
      <Menu class="panel options own" onBack={close} label={t(pad ? 'ui.own' : 'ui.own.keys')}>
        <h2>
          {t(pad ? 'ui.own' : 'ui.own.keys')}
          <small role="status">{t(refused.value ? 'ui.own.taken' : 'ui.own.note')}</small>
        </h2>
        <div class="columns">
          <div>{things.slice(0, half).map(line)}</div>
          <div>
            {things.slice(half).map(line)}
            {pad && (
              <Item
                onChange={() => (settings.swapSticks.value = !settings.swapSticks.value)}
                value={t(settings.swapSticks.value ? 'ui.on' : 'ui.off')}
              >
                {t('ui.own.sticks')}
              </Item>
            )}
          </div>
        </div>
        <Item
          onPick={() => {
            if (pad) {
              settings.buttons.value = {};
              settings.swapSticks.value = false;
            } else settings.keys.value = {};
          }}
          class="last"
        >
          {t('ui.own.usual')}
        </Item>
        <Item onPick={close}>{t('ui.back')}</Item>
      </Menu>
    );
  };
  return Own;
};
