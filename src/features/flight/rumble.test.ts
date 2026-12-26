/** What the hands feel through a controller. */
import { describe, expect, it } from 'vitest';
import type { Input } from '#input/input.ts';
import { startLab, type Lab, type Stick } from '../../../tests/support/lab.ts';
import controls from './controls.ts';

interface Felt {
  strong: number;
  weak: number;
}
/** Holds the stick like this and says how hard the two motors turned, on average. */
const feel = (lab: Lab, seconds: number, stick: Stick = {}): Felt => {
  const axes = { pitch: 0, roll: 0, yaw: 0, climb: 0, ...stick };
  const sum: Felt = { strong: 0, weak: 0 };
  const input = {
    axes,
    device: 'pad',
    take: () => false,
    rumble(strong: number, weak: number, ms: number) {
      sum.strong += strong * ms;
      sum.weak += weak * ms;
    },
  } as unknown as Input;
  const part = controls.create();
  for (let t = 0; t < seconds; t += 1 / 60) {
    part.frame?.({ sim: lab.sim, world: lab.sim.world, input, dt: 1 / 60 });
    lab.sim.advance(1 / 60);
  }
  return { strong: sum.strong / (seconds * 1000), weak: sum.weak / (seconds * 1000) };
};

describe('rumble', () => {
  it('is still in calm flight, and says how close the ground is over the last few metres', async () => {
    const high = await startLab({ height: 25 });
    expect(feel(high, 2)).toEqual({ strong: 0, weak: 0 });
    const low = feel(await startLab({ height: 0.8 }), 2);
    const higher = feel(await startLab({ height: 2.8 }), 2);
    expect(low.weak).toBeGreaterThan(0.08);
    expect(higher.weak).toBeGreaterThan(0.015);
    expect(higher.weak).toBeLessThan(0.7 * low.weak);
    expect(low.strong).toBeLessThan(0.03);
  });

  it('shudders on the way from the hover into flight, and lets go', async () => {
    const lab = await startLab({ height: 25 });
    let most = 0;
    let last = 1;
    for (let k = 0; k < 14; k++) {
      last = feel(lab, 1, { pitch: 0.5 }).strong;
      most = Math.max(most, last);
    }
    expect(most).toBeGreaterThan(0.1);
    expect(last).toBeLessThan(most / 4);
  });
});
