import { signal } from '@preact/signals';
import type { ComponentChildren, JSX } from 'preact';
import type { Action } from '#input/bindings.ts';
import type { Input } from '#input/input.ts';
import { device } from './device.ts';
import { Icon } from './glyph.tsx';
import { inMenu, screen } from './screens.ts';

type Side = 'left' | 'right';
interface Held {
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
}
const held = { left: signal<Held | null>(null), right: signal<Held | null>(null) };

/** Pixels from the middle to full. About a thumb's comfortable reach, whatever the screen. */
const REACH = 58;
const curve = (v: number): number => {
  const m = Math.min(1, Math.max(0, (Math.abs(v) - 0.1) / 0.9));
  return Math.sign(v) * (0.45 * m + 0.55 * m * m * m);
};

/** Two sticks that appear under your thumbs: tilt on the left; climb, descend and turn on the right. */
const Zone = ({ side, input }: { side: Side; input: Input }): JSX.Element => {
  const s = held[side];
  const send = (h: Held | null): void => {
    const x = h ? curve((h.x - h.x0) / REACH) : 0;
    const y = h ? curve((h.y - h.y0) / REACH) : 0;
    if (side === 'left') Object.assign(input.touch, { roll: x, pitch: -y });
    // A thumb seldom moves straight up. Ignore a little sideways while climbing.
    else Object.assign(input.touch, { yaw: Math.abs(x) < Math.abs(y) * 0.35 ? 0 : x, climb: -y });
  };
  const end = (e: PointerEvent): void => {
    if (s.value?.id !== e.pointerId) return;
    s.value = null;
    send(null);
  };
  return (
    <div
      class={`zone ${side}`}
      onPointerDown={(e) => {
        if (s.value || e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture(e.pointerId);
        s.value = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
        input.touched();
      }}
      onPointerMove={(e) => {
        const h = s.value;
        if (h?.id !== e.pointerId) return;
        const far = Math.hypot(e.clientX - h.x0, e.clientY - h.y0);
        const k = far > REACH ? REACH / far : 1;
        s.value = { ...h, x: h.x0 + (e.clientX - h.x0) * k, y: h.y0 + (e.clientY - h.y0) * k };
        send(s.value);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <Thumb side={side} />
    </div>
  );
};

const Thumb = ({ side }: { side: Side }): JSX.Element => {
  const h = held[side].value;
  return (
    <div
      class={h ? 'thumb held' : 'thumb'}
      style={h ? { left: `${h.x0}px`, top: `${h.y0}px`, position: 'fixed' } : undefined}
    >
      <b style={h ? { transform: `translate(${h.x - h.x0}px, ${h.y - h.y0}px)` } : undefined} />
      {side === 'right' ? <span>↑ ↓ ↔</span> : null}
    </div>
  );
};

/** A round button under the thumb's reach, for something that is on a button on the other devices. */
export const Round = ({ action, input }: { action: Action; input: Input }): JSX.Element => (
  <button type="button" class={`round ${action}`} onPointerDown={(e) => input.press(action, e.pointerId)}>
    <Icon name={action} />
  </button>
);

export const Touch = ({
  input,
  children,
}: {
  input: Input;
  children: ComponentChildren;
}): JSX.Element | null => {
  if (device.value !== 'touch' || screen.value !== 'play' || inMenu.value) return null;
  return (
    <div class="touch">
      <Zone side="left" input={input} />
      <Zone side="right" input={input} />
      <div class="rounds">
        <Round action="engine" input={input} />
        <Round action="view" input={input} />
        <Round action="job" input={input} />
        {children}
        <Round action="pause" input={input} />
      </div>
    </div>
  );
};
