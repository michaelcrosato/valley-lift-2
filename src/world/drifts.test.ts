import { describe, expect, it } from 'vitest';
import { FLOWER_STRIDE, flowersIn } from './drifts.ts';
import type { Site } from './site.ts';

/** A camp as large as the one at Larkspur. */
const CAMP: Site = {
  x: -880,
  z: 1080,
  heading: 0,
  pad: 9,
  flower: { low: [0.1, 0.05, 0.3], high: [0.2, 0.1, 0.5], tall: 0.75, petal: 0.03, from: 34, to: 190 },
};
const PER = 16;
const CELL = 0.62;
const SIDE = PER * CELL;

/** Every flower around the camp: how far from its middle, and the block it stands in. */
const flowers = (() => {
  const site = CAMP;
  const reach = site.flower!.to + 40;
  const all: { away: number; x: number; z: number }[] = [];
  for (let z = Math.floor((site.z - reach) / SIDE); z * SIDE < site.z + reach; z++)
    for (let x = Math.floor((site.x - reach) / SIDE); x * SIDE < site.x + reach; x++) {
      const found = flowersIn(site, x, z, PER, CELL);
      for (let o = 0; o < found.length; o += FLOWER_STRIDE) {
        const at = { x: (found[o]! + 0.5) * CELL - site.x, z: (found[o + 1]! + 0.5) * CELL - site.z };
        all.push({ ...at, away: Math.hypot(at.x, at.z) });
      }
    }
  return all;
})();

describe('the flowers a settlement is named after', () => {
  it('stand around it in their thousands, but not where people walk', () => {
    const { from, to } = CAMP.flower!;
    expect(flowers.length).toBeGreaterThan(10_000);
    expect(Math.min(...flowers.map((f) => f.away))).toBeGreaterThan(from * 0.7);
    expect(Math.max(...flowers.map((f) => f.away))).toBeLessThan(to);
  });

  it('come up in swathes, with bare meadow between them', () => {
    // Squares of twelve metres in the ring where it grows best.
    const squares = new Map<string, number>();
    let all = 0;
    for (let z = -90; z < 90; z += 12)
      for (let x = -90; x < 90; x += 12) {
        const away = Math.hypot(x + 6, z + 6);
        if (away < 50 || away > 90) continue;
        squares.set(`${String(x)},${String(z)}`, 0);
        all++;
      }
    for (const f of flowers) {
      const key = `${String(Math.floor((f.x + 90) / 12) * 12 - 90)},${String(Math.floor((f.z + 90) / 12) * 12 - 90)}`;
      if (squares.has(key)) squares.set(key, squares.get(key)! + 1);
    }
    const counts = [...squares.values()];
    expect(counts.filter((n) => n < 12).length / all).toBeGreaterThan(0.2);
    expect(counts.filter((n) => n > 90).length / all).toBeGreaterThan(0.2);
  });

  it('are the same every time', () => {
    const at = [Math.floor(CAMP.x / SIDE) + 6, Math.floor(CAMP.z / SIDE)] as const;
    expect(flowersIn(CAMP, ...at, PER, CELL)).toEqual(flowersIn(CAMP, ...at, PER, CELL));
  });
});
