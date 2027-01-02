import { describe, expect, it } from 'vitest';
import { Simulation } from '#kernel/index.ts';
import { MORNING } from '#world/heavens.ts';
import { between, daily, dayOf, HOUR, hourOf, passTo, rushing } from './api.ts';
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

  it('lets hours rush by, faster and slower again, and never jumps', async () => {
    const sim = await start();
    const { world } = sim;
    let passed = 0;
    sim.listen((e) => {
      if (e.type === 'clock:passed') passed++;
    });
    passTo(world, 17.3, 6);
    let last = hourOf(world);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      expect(rushing(world)).toBe(true);
      sim.advance(0.1);
      const step = hourOf(world) - last;
      expect(step).toBeGreaterThanOrEqual(0);
      most = Math.max(most, step);
      last += step;
    }
    // Half as fast again in the middle as on average, and no more.
    expect(most).toBeLessThan(((17.3 - MORNING) / 60) * 1.6);
    sim.advance(0.1);
    expect([rushing(world), passed]).toEqual([false, 1]);
    expect(hourOf(world)).toBeCloseTo(17.3, 2);
    // And then it is an ordinary clock again.
    sim.advance(HOUR);
    expect(hourOf(world)).toBeCloseTo(18.3, 2);
  });

  it('knows whether it is between two hours, through midnight too', async () => {
    const sim = await start();
    const at = (hour: number): boolean[] => {
      sim.send('clock:pass', { until: hour });
      sim.advance(0.1);
      return [between(20, 6)(sim.world), between(6, 20)(sim.world)];
    };
    expect([19, 21, 3, 7].map(at)).toEqual([
      [false, true],
      [true, false],
      [true, false],
      [false, true],
    ]);
  });

  it('strikes every half hour, but not for the hours you sleep through', async () => {
    const sim = await start();
    const heard: number[] = [];
    sim.listen((e) => {
      if (e.type === 'clock:struck') heard.push(e.data.hour);
    });
    sim.advance(HOUR * 1.5);
    expect(heard).toEqual([9, 9.5, 10]);
    passTo(sim.world, 23.4, 4);
    sim.advance(5);
    expect(heard.length).toBe(3);
    sim.advance(HOUR * 0.7);
    expect(heard.slice(3)).toEqual([23.5, 0]);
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
