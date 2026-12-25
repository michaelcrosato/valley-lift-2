import { afterEach, describe, expect, it, vi } from 'vitest';
import { family, Input } from './input.ts';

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
