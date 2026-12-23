import { describe, expect, it } from 'vitest';
import { Simulation } from '#kernel/index.ts';
import { MORNING } from '#world/heavens.ts';
import { daily, dayOf, HOUR, hourOf } from './api.ts';
import clock from './sim.ts';

const start = (save?: ReturnType<Simulation['save']>): Promise<Simulation> =>
  Simulation.create({
    features: [clock],
    env: { asset: () => Promise.reject(new Error('needs none')) },
    ...(save ? { save } : {}),
  });

describe('the clock', () => {
  it('begins in the morning and takes three minutes an hour', async () => {
    const sim = await start();
    expect(hourOf(sim.world)).toBeCloseTo(MORNING, 3);
    expect(dayOf(sim.world)).toBe(1);
    sim.advance(HOUR);
    expect(hourOf(sim.world)).toBeCloseTo(MORNING + 1, 3);
  });

  it('lets hours go by at once, forward only, and into the next day', async () => {
    const sim = await start();
    const passed: number[] = [];
    sim.listen((e) => {
      if (e.type === 'clock:passed') passed.push(e.data.hours);
    });
    sim.send('clock:pass', { until: 17 });
    sim.advance(0.1);
    expect(hourOf(sim.world)).toBeCloseTo(17, 2);
    expect(dayOf(sim.world)).toBe(1);
    sim.send('clock:pass', { until: 6.5 });
    sim.advance(0.1);
    expect(hourOf(sim.world)).toBeCloseTo(6.5, 2);
    expect(dayOf(sim.world)).toBe(2);
    expect(passed.map((h) => Math.round(h * 10) / 10)).toEqual([8.3, 13.5]);
  });

  it('has things go by the hour, through midnight too', () => {
    const cold = daily([4, 10], [14, 0], [22, 6]);
    expect([4, 9, 14, 18, 22].map(cold)).toEqual([10, 5, 0, 3, 6]);
    expect(cold(1)).toBeCloseTo(8, 6);
    expect(cold(23.999)).toBeCloseTo(cold(0), 2);
  });

  it('is saved', async () => {
    const sim = await start();
    sim.send('clock:pass', { until: 18.25 });
    sim.advance(10);
    const again = await start(sim.save());
    expect(hourOf(again.world)).toBeCloseTo(hourOf(sim.world), 6);
  });
});
