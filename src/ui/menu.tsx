import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import type { Input } from '#input/input.ts';
import type { MessageId } from '#text/messages.ts';
import { t } from '#text/text.ts';
import { device } from './device.ts';
import { Glyph } from './glyph.tsx';
import { uiSound } from './sounds.ts';

/**
 * Menus are ordinary buttons on the page, so a mouse, a finger and a screen reader work by themselves. This adds the
 * stick and the keys: up and down move the browser's own focus, left and right change a value.
 */
interface Handlers {
  change?: ((by: -1 | 1) => void) | undefined;
  back?: (() => void) | undefined;
}
const handlers = new WeakMap<Element, Handlers>();

const boxes = (): Element[] => [...document.querySelectorAll('[data-menu]')];
const itemsIn = (box: Element): HTMLElement[] => [...box.querySelectorAll<HTMLElement>('[data-item]')];

/** Moves on by less than what is in view, so that the last line read is still there. */
const turn = (pages: Element, by: -1 | 1): void => {
  const was = pages.scrollTop;
  pages.scrollTop += by * pages.clientHeight * 0.4;
  if (pages.scrollTop !== was) uiSound('move');
};

/** Moves through whatever menu is on top. The host calls it once a frame. */
export const steerMenu = (input: Input): void => {
  const box = boxes().at(-1);
  if (!box) return;
  const items = itemsIn(box);
  const at = items.indexOf(document.activeElement as HTMLElement);
  const go = (to: number): void => {
    items[(to + items.length) % items.length]?.focus();
    uiSound('move');
  };
  if (at < 0 && items.length > 0 && device.value !== 'touch') items[0]?.focus();
  const pages = box.querySelector('[data-pages]');
  if (pages) {
    if (input.take('down')) turn(pages, 1);
    if (input.take('up')) turn(pages, -1);
  }
  if (input.take('down')) go(at + 1);
  if (input.take('up')) go(at < 0 ? 0 : at - 1);
  const here = at >= 0 ? handlers.get(items[at]!) : undefined;
  const change = (by: -1 | 1): void => {
    if (!here?.change) return;
    here.change(by);
    uiSound('change');
  };
  if (input.take('right')) change(1);
  if (input.take('left')) change(-1);
  if (input.take('confirm') && at >= 0) items[at]!.click();
  if (input.take('back') || input.take('pause')) {
    const back = handlers.get(box)?.back;
    if (back) uiSound('no');
    back?.();
  }
};

export interface MenuProps {
  readonly class?: string;
  /** Button B, Escape. Leave it out where there is nothing to go back to. */
  readonly onBack?: () => void;
  readonly label?: string;
  readonly children: ComponentChildren;
}

/** A group of items that has the controls while it is open. */
export const Menu = ({ class: name, onBack, label, children }: MenuProps): JSX.Element => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) handlers.set(box.current, { back: onBack });
  });
  useEffect(() => {
    if (!box.current || device.peek() === 'touch') return;
    const items = itemsIn(box.current);
    (items.find((i) => i.dataset.item === 'first') ?? items[0])?.focus();
  }, []);
  return (
    <div class={name} ref={box} data-menu role="dialog" aria-label={label}>
      {children}
    </div>
  );
};

export interface ItemProps {
  readonly children: ComponentChildren;
  readonly onPick?: () => void;
  readonly onChange?: (by: -1 | 1) => void;
  /** Shown on the right, between arrows when it can be changed. */
  readonly value?: ComponentChildren;
  readonly first?: boolean;
  readonly class?: string;
}

/** One line of a menu. */
export const Item = ({
  children,
  onPick,
  onChange,
  value,
  first,
  class: name = '',
}: ItemProps): JSX.Element => {
  const self = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (self.current) handlers.set(self.current, { change: onChange });
  });
  return (
    <button
      ref={self}
      type="button"
      class={`item ${name}`}
      data-item={first ? 'first' : ''}
      onPointerEnter={(e) => e.pointerType === 'mouse' && self.current?.focus()}
      onClick={() => {
        uiSound(onPick ? 'yes' : 'change');
        if (onPick) onPick();
        else onChange?.(1);
      }}
    >
      <span class="item-label">{children}</span>
      {value !== undefined && (
        <span class="item-value">
          {onChange && <i aria-hidden="true">‹</i>}
          <span>{value}</span>
          {onChange && <i aria-hidden="true">›</i>}
        </span>
      )}
    </button>
  );
};

/**
 * Something to read inside a menu that may be longer than the screen. Up and down move it instead of the choice, so such
 * a menu has only one thing to choose: the way out.
 */
export const Pages = ({
  from = 'start',
  children,
}: {
  /** Which end to begin at. */
  readonly from?: 'start' | 'end';
  readonly children: ComponentChildren;
}): JSX.Element => {
  const self = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (self.current && from === 'end') self.current.scrollTop = self.current.scrollHeight;
  }, [from]);
  return (
    <div class="pages" ref={self} data-pages>
      {children}
    </div>
  );
};

/** The strip that says what the buttons do here. Not on touch screens, where the buttons are right there. */
export const Legend = ({
  items,
}: {
  items: readonly (readonly ['confirm' | 'back', MessageId])[];
}): JSX.Element | null =>
  device.value === 'touch' ? null : (
    <div class="legend">
      {items.map(([name, id]) => (
        <span key={name}>
          <Glyph name={name} /> {t(id)}
        </span>
      ))}
    </div>
  );
