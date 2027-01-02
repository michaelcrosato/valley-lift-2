/** The button that opens the hook: easy where nothing can break, and hard to press by mistake where it can. */
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '#kernel/index.ts';
import type { Input } from '#input/input.ts';
import { startLab, type Lab, type Stick } from '../../../tests/support/lab.ts';
import controls from './controls.ts';
import { letting } from './ui/shared.ts';

/** Somebody with a finger on the button, or not. */
const pilot = (lab: Lab) => {
  const part = controls.create();
  part.reset?.();
  let down = false;
  let fresh = false;
  const input = {
    axes: {},
    take: (a: string) => a === 'drop' && fresh && !(fresh = false),
    held: (a: string) => a === 'drop' && down,
    rumble: () => undefined,
  } as unknown as Input;
  let told = lab.events.length;
  return (seconds: number, press: boolean, stick: Stick = {}): void => {
    fresh = press && !down;
    down = press;
    lab.sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0, ...stick });
    for (let t = 0; t < seconds - 1e-6; t += 1 / 60) {
      part.frame?.({ sim: lab.sim, world: lab.sim.world, input, dt: 1 / 60 });
      fresh = false;
      lab.sim.advance(1 / 60);
      for (const e of lab.events.slice(told)) part.event?.(e as unknown as GameEvent, input, lab.sim.world);
      told = lab.events.length;
    }
  };
};
const freed = (lab: Lab): boolean => lab.events.some((e) => e.type === 'hook:freed');

describe('letting go of a load', () => {
  it('takes a long press in the air, and says so after a short one', async () => {
    const lab = await startLab({ height: 26, slung: 320 });
    const hand = pilot(lab);
    hand(1, false);
    expect(letting.value).toBeUndefined();
    hand(0.2, true);
    hand(0.5, false);
    expect(freed(lab)).toBe(false);
    expect(letting.value).toEqual({ how: 'hold', share: 0 });
    hand(3, false);
    expect(letting.value).toBeUndefined();
    hand(0.5, true);
    expect(letting.value!.share).toBeGreaterThan(0.5);
    expect(freed(lab)).toBe(false);
    hand(0.5, true);
    expect(freed(lab)).toBe(true);
    expect(letting.value).toBeUndefined();
  });

  it('takes one press once it stands, and the button is shown then', async () => {
    const lab = await startLab({ height: 26, slung: 320 });
    const hand = pilot(lab);
    for (let i = 0; i < 60 && !lab.events.some((e) => e.type === 'hook:set'); i++)
      hand(0.25, false, { climb: -1 });
    hand(0.2, false);
    expect(letting.value).toEqual({ how: 'now', share: 0 });
    hand(0.05, true);
    expect(freed(lab)).toBe(true);
    expect(lab.load!.slung.condition).toBe(1);
  });

  it('is not offered to somebody who has only just been hooked on', async () => {
    const lab = await startLab({ slung: 320 });
    pilot(lab)(1, false);
    expect(letting.value).toBeUndefined();
  });
});
