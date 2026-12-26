import { describe, expect, it } from 'vitest';
import { route, type Point, type Wall } from './route.ts';

const long = (from: Point, way: readonly Point[]): number =>
  way.reduce((sum, p, i) => sum + Math.hypot(p.x - (way[i - 1] ?? from).x, p.z - (way[i - 1] ?? from).z), 0);
/** How deep inside a wall a way goes, sampled every few centimetres. */
const inside = (from: Point, way: readonly Point[], w: Wall): number => {
  let worst = -Infinity;
  let a = from;
  for (const b of way) {
    for (let t = 0; t <= 1; t += 0.01) {
      const x = a.x + (b.x - a.x) * t - w.x;
      const z = a.z + (b.z - a.z) * t - w.z;
      const [c, s] = [Math.cos(w.heading), Math.sin(w.heading)];
      worst = Math.max(
        worst,
        Math.min(w.wide / 2 - Math.abs(x * c + z * s), w.long / 2 - Math.abs(z * c - x * s)),
      );
    }
    a = b;
  }
  return worst;
};

describe('a way on foot', () => {
  const tent: Wall = { x: 0, z: 0, heading: 0.4, wide: 4, long: 8 };

  it('is straight when nothing is in the way', () => {
    expect(route({ x: -8, z: -6 }, { x: 8, z: -9 }, [tent])).toEqual([{ x: 8, z: -9 }]);
  });

  it('goes round a wall, and not further than it must', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.37) {
      const from = { x: Math.cos(a) * 9, z: Math.sin(a) * 9 };
      const to = { x: -from.x, z: -from.z };
      const way = route(from, to, [tent]);
      expect(way.at(-1)).toEqual(to);
      expect(inside(from, way, tent)).toBeLessThan(-0.4);
      expect(long(from, way)).toBeLessThan(18 * 1.35);
    }
  });

  it('finds the gap between two', () => {
    const left: Wall = { x: -6, z: 0, heading: 0, wide: 9, long: 1 };
    const right: Wall = { x: 5, z: 0, heading: 0, wide: 9, long: 1 };
    const from = { x: 6, z: 5 };
    const way = route(from, { x: -7, z: -5 }, [left, right]);
    for (const w of [left, right]) expect(inside(from, way, w)).toBeLessThan(-0.4);
    // Through the gap at x -1.5 to 0.5, not round the ends.
    expect(long(from, way)).toBeLessThan(19);
  });

  it('leads out of a tent, and past a wall somebody leans on', () => {
    const out = { x: 0, z: -9 };
    expect(route({ x: 0, z: 0 }, out, [tent])).toEqual([out]);
    const wall: Wall = { x: 0, z: 0, heading: 0, wide: 6, long: 0.4 };
    const from = { x: 0, z: 0.35 };
    const way = route(from, { x: 0, z: -3 }, [wall]);
    expect(inside(from, way, wall)).toBeLessThan(0);
  });

  it('is narrower where that saves a long way round, and only there', () => {
    // A gap of 0.8 m in a long wall, and one of 2 m a few steps further.
    const at = (from: number, to: number): Wall => ({
      ...{ x: (from + to) / 2, z: 0, heading: 0, wide: to - from, long: 1 },
    });
    const from = { x: 0, z: 3 };
    const to = { x: 0, z: -3 };
    const far = [at(-40, -0.4), at(0.4, 40)];
    expect(route(from, to, far)).toEqual([to]);
    const near = [at(-40, -0.4), at(0.4, 2), at(4, 40)];
    expect(route(from, to, near)[0]!.x).toBeGreaterThan(2.4);
  });

  it('never leads over an edge, not even for somebody who has come too close to it', () => {
    // A road 6.7 m wide between two drops, with a helicopter on it.
    const edges: Wall[] = [-1, 1].map((s) => ({
      x: s * 7.35,
      z: 0,
      heading: 0,
      wide: 8,
      long: 90,
      drop: true,
    }));
    for (let i = 0; i < 60; i++) {
      const hull: Wall = {
        x: ((i * 7) % 30) / 10 - 1.5,
        z: 0,
        heading: 0.3 - (i % 7) * 0.1,
        wide: 2.4,
        long: 5,
      };
      const from = { x: -3.6 + ((i * 13) % 72) / 10, z: 5 };
      const to = { x: 3.6 - ((i * 29) % 72) / 10, z: -5 };
      let a = from;
      for (const b of route(from, to, [...edges, hull])) {
        for (let t = 0; t <= 1; t += 0.05) expect(Math.abs(a.x + (b.x - a.x) * t)).toBeLessThan(3.7);
        a = b;
      }
    }
  });

  it('is quick, however many walls there are', () => {
    const walls = Array.from({ length: 34 }, (_, i): Wall => ({
      x: ((i * 37) % 70) - 35,
      z: ((i * 23) % 70) - 35,
      heading: i,
      wide: 7,
      long: 10,
    }));
    const start = performance.now();
    for (let i = 0; i < 20; i++) route({ x: -48, z: i }, { x: 48, z: -i }, walls);
    expect((performance.now() - start) / 20).toBeLessThan(15);
  });
});
