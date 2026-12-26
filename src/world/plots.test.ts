import { describe, expect, it } from 'vitest';
import { Rng } from '#kernel/index.ts';
import { fromPlots, plotAt, toPlots, WOODLOT } from './plots.ts';

const rng = new Rng(8);
const spots = Array.from({ length: 4000 }, () => ({ x: rng.range(-4000, 4000), z: rng.range(-4000, 4000) }));

describe('fields', () => {
  it('finds its way to the flat grid and back', () => {
    for (const s of spots) {
      const { u, v } = toPlots(s.x, s.z);
      const back = fromPlots(u, v);
      expect(Math.hypot(back.x - s.x, back.z - s.z)).toBeLessThan(0.01);
    }
  });

  it('puts every spot inside its own field, and makes fields a cart can turn in', () => {
    for (const s of spots) {
      const f = plotAt(s.x, s.z);
      expect(f.along).toBeGreaterThanOrEqual(0);
      expect(f.along).toBeLessThanOrEqual(f.long);
      expect(f.across).toBeGreaterThanOrEqual(-1e-9);
      expect(f.across).toBeLessThanOrEqual(f.wide + 1e-9);
      expect(f.wide).toBeGreaterThan(20);
      expect(f.wide).toBeLessThan(140);
      expect(f.long).toBeGreaterThan(130);
    }
  });

  it('gives neighbouring spots the same field unless there is a border between them', () => {
    for (const s of spots) {
      const f = plotAt(s.x, s.z);
      const edge = Math.min(f.along, f.long - f.along, f.across, f.wide - f.across);
      if (edge < 2) continue;
      expect(plotAt(s.x + 0.7, s.z - 0.7).id).toEqual(f.id);
    }
  });

  it('uses the land for a bit of everything', () => {
    const uses = Array.from({ length: WOODLOT + 1 }, () => 0);
    for (const s of spots) uses[plotAt(s.x, s.z).use]! += 1 / spots.length;
    for (const share of uses) expect(share).toBeGreaterThan(0.02);
    expect(uses[0]).toBeGreaterThan(0.2);
  });
});
