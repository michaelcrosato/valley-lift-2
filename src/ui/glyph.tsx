import type { JSX } from 'preact';
import {
  FIXED_BUTTONS,
  FIXED_KEYS,
  type Action,
  type FixedAction,
  type KeyOwn,
  type PadButton,
  type PadOwn,
} from '#input/bindings.ts';
import type { MessageId } from '#text/messages.ts';
import { t } from '#text/text.ts';
import { device, keyLetters, padFamily } from './device.ts';
import { ownButtons, ownKeys, settings } from './settings.ts';

/** Things a picture can stand for: every button, and the ways to push a stick. */
export type GlyphName = Action | KeyOwn | 'tilt' | 'yaw' | 'look';

const NAMED: Record<string, MessageId> = {
  Space: 'ui.key.space',
  ShiftLeft: 'ui.key.shift',
  ShiftRight: 'ui.key.shift.right',
  Enter: 'ui.key.enter',
  Escape: 'ui.key.escape',
  Tab: 'ui.key.tab',
  Backspace: 'ui.key.backspace',
};
const ARROWS: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };

const Key = ({ code }: { code: string }): JSX.Element => {
  const named = NAMED[code];
  return <kbd class="key">{named ? t(named) : (ARROWS[code] ?? letterOf(code))}</kbd>;
};
/** What is printed on a key, as far as the browser tells. */
const letterOf = (code: string): string => {
  // The number keys give other signs on some boards, but the number is printed on all of them.
  if (/^Digit/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return t('ui.key.numpad', { key: SIGNS[code.slice(6)] ?? code.slice(6) });
  const known = keyLetters.value.get(code) ?? SIGNS[code];
  return (known ?? code.replace(/^Key/, '').replace(/(?<=[a-z])(?=[A-Z])/g, ' ')).toUpperCase();
};

const SIGNS: Record<string, string> = {
  ...{ Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Quote: "'", Backquote: '`', Backslash: '\\' },
  ...{ BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=' },
  ...{ Add: '+', Subtract: '-', Multiply: '×', Divide: '÷', Decimal: '.' },
};

const PLAYSTATION: Partial<Record<PadButton, JSX.Element>> = {
  a: <path d="M7 7 17 17 M17 7 7 17" />,
  b: <circle cx="12" cy="12" r="5.6" />,
  x: <rect x="7" y="7" width="10" height="10" />,
  y: <path d="M12 6 18 16.6 H6 Z" />,
};
const FACE_COLOUR: Partial<Record<PadButton, string>> = {
  a: '#7fc35f',
  b: '#ec6a5c',
  x: '#5fa8ec',
  y: '#f0c04a',
};
/** The same four places carry other letters on Nintendo pads. */
const NINTENDO: Partial<Record<PadButton, string>> = { a: 'B', b: 'A', x: 'Y', y: 'X' };
const SHOULDER: Record<string, readonly [xbox: string, playstation: string, nintendo: string]> = {
  lb: ['LB', 'L1', 'L'],
  rb: ['RB', 'R1', 'R'],
  lt: ['LT', 'L2', 'ZL'],
  rt: ['RT', 'R2', 'ZR'],
};

const Pad = ({ b }: { b: PadButton }): JSX.Element => {
  const maker = padFamily.value;
  const wide = SHOULDER[b];
  if (wide) return <kbd class="pill">{wide[maker === 'xbox' ? 0 : maker === 'playstation' ? 1 : 2]}</kbd>;
  if (b in FACE_COLOUR) {
    const shape = maker === 'playstation' ? PLAYSTATION[b] : undefined;
    return (
      <kbd class="face" style={{ color: maker === 'xbox' ? FACE_COLOUR[b] : undefined }}>
        {shape ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {shape}
          </svg>
        ) : maker === 'nintendo' ? (
          NINTENDO[b]
        ) : (
          b.toUpperCase()
        )}
      </kbd>
    );
  }
  if (b === 'ls' || b === 'rs') return <Stick side={b === 'ls' ? 'L' : 'R'} pressed />;
  if (b === 'up' || b === 'down' || b === 'left' || b === 'right')
    return <kbd class="face">{ARROWS[`Arrow${b[0]!.toUpperCase()}${b.slice(1)}`]}</kbd>;
  return (
    <kbd class="face">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {b === 'start' ? (
          <path d="M6 8 H18 M6 12 H18 M6 16 H18" />
        ) : (
          <path d="M5 8 H14 V15 H5 Z M10 10.5 H19 V17 H10 Z" />
        )}
      </svg>
    </kbd>
  );
};

const Stick = ({ side, pressed }: { side: 'L' | 'R'; pressed?: boolean }): JSX.Element => (
  <kbd
    class={pressed ? 'stick pressed' : 'stick'}
    aria-label={t(side === 'L' ? 'ui.stick.left' : 'ui.stick.right')}
  >
    <span>{side}</span>
  </kbd>
);

/** A picture of the button for something, on whatever the player is holding. */
export const Glyph = ({ name }: { name: GlyphName }): JSX.Element => {
  if (device.value === 'touch') return <TouchMark name={name} />;
  const pad = device.value === 'pad';
  if (pad && (name === 'tilt' || name === 'look'))
    return <Stick side={(name === 'tilt') === settings.swapSticks.value ? 'R' : 'L'} />;
  if (name === 'look') return <kbd class="key">{t('ui.key.mouse')}</kbd>;
  if (name === 'yaw')
    return (
      <>
        <Glyph name="turnLeft" />
        <Glyph name="turnRight" />
      </>
    );
  if (name === 'tilt')
    return (
      <span class="keys">
        {(['forward', 'leanLeft', 'backward', 'leanRight'] as const).map((n) => (
          <Glyph key={n} name={n} />
        ))}
      </span>
    );
  if (!pad)
    return (
      <Key code={(name in FIXED_KEYS ? FIXED_KEYS[name as FixedKey] : ownKeys.value[name as KeyOwn])[0]!} />
    );
  return (
    <Pad
      b={name in FIXED_BUTTONS ? FIXED_BUTTONS[name as FixedAction] : ownButtons.value[name as PadOwn][0]!}
    />
  );
};
type FixedKey = keyof typeof FIXED_KEYS;

/** On a touch screen the picture is the control itself, small. */
const TouchMark = ({ name }: { name: GlyphName }): JSX.Element => {
  if (name === 'look') return <kbd class="key">{t('ui.key.drag')}</kbd>;
  if (name === 'tilt') return <Stick side="L" />;
  if (name === 'forward' || name === 'backward' || name === 'leanLeft' || name === 'leanRight')
    return <Stick side="L" />;
  if (name === 'turnLeft' || name === 'turnRight') return <TouchMark name="yaw" />;
  if (name === 'climb' || name === 'descend' || name === 'yaw')
    return (
      <kbd class="stick">
        <span>{name === 'climb' ? '↑' : name === 'descend' ? '↓' : '↔'}</span>
      </kbd>
    );
  return (
    <kbd class="face">
      <Icon name={name} />
    </kbd>
  );
};

/** Small line drawings for the round touch buttons. */
export const Icon = ({ name }: { name: Action }): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true" class="icon">
    {name === 'engine' ? (
      <path d="M12 4 V12 M7.4 6.6 A7.4 7.4 0 1 0 16.6 6.6" />
    ) : name === 'view' ? (
      <path d="M3.5 12 C7 6.6 17 6.6 20.5 12 C17 17.4 7 17.4 3.5 12 Z M12 9.4 A2.6 2.6 0 1 0 12 14.6 A2.6 2.6 0 1 0 12 9.4" />
    ) : name === 'lamp' ? (
      <path d="M4 8.5 H8 A4.5 3.5 0 0 1 8 15.5 H4 Z M14.5 12 H20.5 M14 8.4 19 5.6 M14 15.6 19 18.4" />
    ) : name === 'rest' ? (
      <path d="M18.6 14.6 A7.4 7.4 0 1 1 9.4 5.4 A5.9 5.9 0 0 0 18.6 14.6 Z" />
    ) : name === 'tune' ? (
      <path d="M3.5 7.5 H20.5 V18.5 H3.5 Z M7 3.5 16 7.5 M8.5 10.6 A2.4 2.4 0 1 0 8.5 15.4 A2.4 2.4 0 1 0 8.5 10.6 M14 11 H17.5 M14 15 H17.5" />
    ) : name === 'drop' ? (
      <path d="M10.5 3.5 V12.6 A3.7 3.7 0 1 1 3.2 11.6 M17.6 9.5 V18.6 M14.6 15.8 17.6 18.8 20.6 15.8" />
    ) : name === 'map' ? (
      <path d="M4 6.6 9.3 4.6 14.7 6.8 20 4.8 V17.4 L14.7 19.4 9.3 17.2 4 19.2 Z M9.3 4.6 V17.2 M14.7 6.8 V19.4" />
    ) : name === 'pause' ? (
      <path d="M9 6 V18 M15 6 V18" />
    ) : name === 'job' ? (
      <path d="M6.5 4.5 H17.5 V19.5 H6.5 Z M9.5 9 H14.5 M9.5 12.5 H14.5" />
    ) : (
      <path d="M5.5 12.5 10 17 18.5 7.5" />
    )}
  </svg>
);
