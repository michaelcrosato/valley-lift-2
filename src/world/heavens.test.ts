import { describe, expect, it } from 'vitest';
import { heavensAt, moonAt, MORNING, sunAt } from './heavens.ts';

const DEGREE = Math.PI / 180;

describe('sun and moon', () => {
  it('light the first morning as they always did', () => {
    const { heading, elevation } = sunAt(MORNING);
    expect(heading).toBeCloseTo(2.02, 2);
    expect(elevation).toBeCloseTo(0.36, 2);
  });

  it('keep the sun low: up at six in the east, highest at noon in the south, down at eighteen in the west', () => {
    expect(sunAt(6).elevation).toBeCloseTo(0, 5);
    expect(sunAt(18).elevation).toBeCloseTo(0, 5);
    expect(sunAt(12).elevation / DEGREE).toBeCloseTo(33, 5);
    const quarters = [6, 12, 18].map((h) => sunAt(h).heading / DEGREE);
    expect(quarters[0]).toBeGreaterThan(70);
    expect(quarters[0]).toBeLessThan(100);
    expect(quarters[1]).toBeGreaterThan(160);
    expect(quarters[1]).toBeLessThan(190);
    expect(quarters[2]).toBeGreaterThan(250);
    expect(quarters[2]).toBeLessThan(280);
  });

  it('never leave a night without a moon above the hills', () => {
    for (let h = 0; h < 24; h += 0.05) {
      const s = heavensAt(h);
      if (s.moonlight > 0.5) expect(moonAt(h).elevation / DEGREE, `at ${h.toFixed(2)}`).toBeGreaterThan(14);
    }
    expect(heavensAt(0).moonlight).toBe(1);
    expect(heavensAt(0).night).toBe(1);
    expect(heavensAt(12).moonlight).toBe(0);
    expect(heavensAt(12).night).toBe(0);
  });

  it('change places while neither of them throws a shadow', () => {
    for (let h = 0; h < 24; h += 1 / 60) {
      const a = heavensAt(h);
      const b = heavensAt(h + 1 / 60);
      if (a.by === b.by) continue;
      expect(a.moonlight).toBe(0);
      expect(b.moonlight).toBe(0);
      expect(a.sun.elevation / DEGREE).toBeLessThan(-3);
    }
  });
});
