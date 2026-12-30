import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assign,
  BUTTONS,
  FIXED_BUTTONS,
  FIXED_KEYS,
  keyLayout,
  KEYS,
  mayButton,
  mayKey,
  PAD,
  padLayout,
  type PadButton,
} from './bindings.ts';
import { family, Input, type Heard } from './input.ts';

/** What browsers really call these. */
describe('controller symbols', () => {
  it.each([
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'],
    ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox'],
    ['045e-02ea-Microsoft X-Box One S pad', 'xbox'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation'],
    ['054c-0ce6-DualSense Wireless Controller', 'playstation'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo'],
    ['Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)', 'nintendo'],
    ['Some pad nobody has heard of', 'xbox'],
    ['', 'xbox'],
  ])('%s', (id, expected) => {
    expect(family(id)).toBe(expected);
  });
});

describe('a button on the screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is down until that finger is lifted, wherever on the page that happens', () => {
    const page = new EventTarget();
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const lift = (pointerId: number): boolean =>
      page.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId }));
    const input = new Input(new EventTarget() as HTMLElement);
    const frame = (): boolean => {
      input.settle();
      input.poll(1 / 60);
      return input.pressed('drop');
    };
    expect(frame()).toBe(false);
    input.press('drop', 7);
    expect(frame()).toBe(true);
    expect(input.held('drop')).toBe(true);
    // It is one press, however long.
    expect(frame()).toBe(false);
    expect(input.held('drop')).toBe(true);
    lift(8);
    frame();
    expect(input.held('drop')).toBe(true);
    lift(7);
    frame();
    expect(input.held('drop')).toBe(false);
  });

  it('is pressed even if the finger is gone again before anybody looks', () => {
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const input = new Input(new EventTarget() as HTMLElement);
    input.tap('drop');
    input.poll(1 / 60);
    expect(input.take('drop')).toBe(true);
    expect(input.device).toBe('touch');
  });
});

/** Every button in a layout, one after the other. */
const every = (layout: Readonly<Record<string, readonly string[]>>): string[] => Object.values(layout).flat();
const sound = (layout: Readonly<Record<string, readonly string[]>>): void => {
  expect(new Set(every(layout)).size).toBe(every(layout).length);
  for (const list of Object.values(layout)) expect(list.length).toBeGreaterThan(0);
};

describe("the player's own buttons", () => {
  it('begin as buttons that may be chosen, and none of them twice', () => {
    sound(BUTTONS);
    sound(KEYS);
    for (const b of every(BUTTONS)) expect(mayButton(b), b).toBe(true);
    for (const k of every(KEYS)) expect(mayKey(k), k).toBe(true);
    expect(padLayout({})).toEqual(BUTTONS);
    expect(keyLayout({})).toEqual(KEYS);
  });

  it('leaves yes, no and the menu where they are', () => {
    for (const a of ['confirm', 'back', 'pause'] as const) {
      expect(mayButton(FIXED_BUTTONS[a]), a).toBe(false);
      expect(mayKey(FIXED_KEYS[a][0]), a).toBe(false);
    }
  });

  it('change places when two meet', () => {
    const now = assign(BUTTONS, 'engine', 'y');
    expect(now.engine).toEqual(['y']);
    expect(now.view).toEqual(['x']);
    sound(now);
    // It had a second key, so it does not need the old one.
    const keys = assign(KEYS, 'engine', 'Space');
    expect(keys.engine).toEqual(['Space']);
    expect(keys.climb).toEqual(['ArrowUp']);
    sound(keys);
    // One of its own spare keys comes to the front.
    expect(assign(KEYS, 'climb', 'ArrowUp').climb).toEqual(['ArrowUp']);
  });

  it('are never shared and never missing, whatever is changed and in whatever order', () => {
    const pad = Object.keys(PAD).filter(mayButton);
    let buttons = BUTTONS;
    let keys = KEYS;
    let seed = 7;
    const any = <T>(list: readonly T[]): T => {
      seed = (seed * 48271) % 2147483647;
      return list[seed % list.length]!;
    };
    const board = [...every(KEYS), 'KeyZ', 'KeyM', 'Comma', 'Numpad5'];
    for (let i = 0; i < 400; i++) {
      buttons = assign(buttons, any(Object.keys(BUTTONS) as (keyof typeof BUTTONS)[]), any(pad));
      keys = assign(keys, any(Object.keys(KEYS) as (keyof typeof KEYS)[]), any(board));
      sound(buttons);
      sound(keys);
    }
    // And a page that is loaded again finds them as they were left.
    expect(padLayout(JSON.parse(JSON.stringify(buttons)))).toEqual(buttons);
    expect(keyLayout(JSON.parse(JSON.stringify(keys)))).toEqual(keys);
  });

  it.each([
    ['nothing', null],
    ['a list', [1, 2]],
    ['wrong things', { engine: 'x', view: [3, null, 'nonsense', 'a'], lamp: {} }],
    ['one button for everything', Object.fromEntries(Object.keys(BUTTONS).map((k) => [k, ['x']]))],
    ['a button that something else has now', { job: ['rt', 'lt', 'lb', 'rb', 'x', 'y', 'rs'] }],
  ])('survive %s in the browser', (_, kept) => {
    sound(padLayout(kept));
    sound(keyLayout(kept));
    expect(every(padLayout(kept)).every(mayButton)).toBe(true);
    expect(every(keyLayout(kept)).every(mayKey)).toBe(true);
  });
});

describe('choosing a button', () => {
  afterEach(() => vi.unstubAllGlobals());

  const table = () => {
    const page = new EventTarget();
    const down = new Set<PadButton>();
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('navigator', {
      getGamepads: () => [
        {
          id: 'Xbox',
          connected: true,
          mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, i) => {
            const pressed = [...down].some((b) => PAD[b] === i);
            return { pressed, value: pressed ? 1 : 0 };
          }),
        },
      ],
    });
    const input = new Input(new EventTarget() as HTMLElement);
    return {
      input,
      down,
      frame: () => {
        input.settle();
        input.poll(1 / 60);
      },
      key: (type: 'keydown' | 'keyup', code: string) =>
        page.dispatchEvent(
          Object.assign(new Event(type, { cancelable: true }), { code, repeat: false, ctrlKey: false }),
        ),
    };
  };

  it('tells whoever listens, and nobody else', () => {
    const { input, down, frame, key } = table();
    // Nobody is typing in a field.
    vi.stubGlobal('HTMLInputElement', Map);
    vi.stubGlobal('HTMLTextAreaElement', Map);
    const heard: Heard[] = [];
    // The button that opened the screen is still down, and is not the answer.
    down.add('a');
    frame();
    const stop = input.listen((h) => heard.push(h));
    frame();
    expect(heard).toEqual([]);
    down.clear();
    frame();
    down.add('x');
    frame();
    frame();
    key('keydown', 'KeyR');
    expect(heard).toEqual([{ button: 'x' }, { key: 'KeyR' }]);
    expect(input.pressed('engine')).toBe(false);
    stop();
    frame();
    expect(input.held('engine')).toBe(false);
    down.clear();
    frame();
    down.add('x');
    frame();
    expect(input.pressed('engine')).toBe(true);
  });

  it('does what it was changed to, on both', () => {
    const { input, down, frame, key } = table();
    // Nobody is typing in a field.
    vi.stubGlobal('HTMLInputElement', Map);
    vi.stubGlobal('HTMLTextAreaElement', Map);
    input.buttons = assign(BUTTONS, 'climb', 'y');
    input.keys = assign(KEYS, 'turnLeft', 'KeyZ');
    down.add('y');
    for (let i = 0; i < 60; i++) frame();
    expect(input.axes.climb).toBeGreaterThan(0.9);
    expect(input.held('view')).toBe(false);
    down.clear();
    key('keydown', 'KeyZ');
    for (let i = 0; i < 60; i++) frame();
    expect(input.axes.yaw).toBeLessThan(-0.9);
    expect(Math.abs(input.axes.climb)).toBeLessThan(0.05);
  });
});
