import { describe, expect, it } from 'vitest';
import type { Fold } from '#world/flocks.ts';
import { fromPlots, toPlots } from '#world/plots.ts';
import { frightens, gather, live, spread, type Flock, type Fright, type Post } from './flock.ts';

/** A pasture of 150 by 60 metres with a flock in the middle of it. */
const middle = fromPlots(300, 300);
const fold: Fold = {
  ...{ id: 77, x: middle.x, z: middle.z, count: 18 },
  ...{ u0: 225, u1: 375, v0: 270, v1: 330 },
};
const DT = 0.1;
/** A helicopter at a spot from the middle of the pasture. */
const over = (east: number, south: number, high: number, rotor = 1): Fright => {
  const [x, z] = [fold.x + east, fold.z + south];
  return { x, z, at: (sx, sz) => frightens(Math.hypot(sx - x, sz - z), high, rotor) };
};
const wait = (f: Flock, seconds: number, fright?: Fright, posts?: readonly Post[]): void => {
  for (let i = 0; i < seconds / DT; i++) live(f, DT, fright, posts);
};
const centre = (f: Flock): { x: number; z: number } => ({
  x: f.sheep.reduce((a, s) => a + s.x, 0) / f.sheep.length,
  z: f.sheep.reduce((a, s) => a + s.z, 0) / f.sheep.length,
});
const wide = (f: Flock): number => {
  const m = centre(f);
  return Math.max(...f.sheep.map((s) => Math.hypot(s.x - m.x, s.z - m.z)));
};
const fastest = (f: Flock): number => Math.max(...f.sheep.map((s) => s.speed));

describe('a flock of sheep', () => {
  it('grazes: most of them eat, none of them hurries, and they stay together', () => {
    const f = gather(fold);
    const eating: number[] = [];
    for (let k = 0; k < 60; k++) {
      wait(f, 5);
      expect(fastest(f)).toBeLessThan(1.2);
      expect(f.bolts).toBe(false);
      eating.push(f.sheep.filter((s) => s.head < 0.2).length / fold.count);
    }
    expect(eating.reduce((a, v) => a + v, 0) / eating.length).toBeGreaterThan(0.75);
    expect(wide(f)).toBeLessThan(2 * spread(fold));
    // They get about, too.
    expect(f.sheep.every((s) => s.way > 3)).toBe(true);
  });

  it('runs from a helicopter that comes low, bunches up, and is back at its grass a few minutes later', () => {
    const f = gather(fold);
    wait(f, 20);
    const loose = wide(f);
    // It comes in from the south and hovers beside them.
    let quick = 0;
    for (let k = 0; k < 60; k++) {
      live(f, DT, over(0, 90 - k, 15));
      quick = Math.max(quick, fastest(f));
    }
    expect(f.bolts).toBe(true);
    expect(quick).toBeGreaterThan(4.5);
    expect(quick).toBeLessThan(7.5);
    wait(f, 5, over(0, 30, 15));
    const ran = centre(f);
    expect(Math.hypot(ran.x - fold.x, ran.z - (fold.z + 30))).toBeGreaterThan(40);
    expect(wide(f)).toBeLessThan(0.8 * loose);

    wait(f, 25);
    expect(f.bolts).toBe(false);
    wait(f, 200);
    const home = centre(f);
    expect(Math.hypot(home.x - fold.x, home.z - fold.z)).toBeLessThan(8);
    expect(f.sheep.filter((s) => s.head < 0.2).length).toBeGreaterThan(fold.count * 0.6);
  });

  it('only looks up at one that goes over high, and does not mind one that stands there switched off', () => {
    const high = gather(fold);
    wait(high, 10, over(0, 0, 95));
    expect(high.bolts).toBe(false);
    expect(fastest(high)).toBeLessThan(1.2);

    const parked = gather(fold);
    wait(parked, 30, over(12, 0, 0, 0));
    expect(parked.bolts).toBe(false);
    expect(parked.sheep.some((s) => s.fear > 0.05)).toBe(false);

    // Halfway they lift their heads, and that is all.
    const between = gather(fold);
    wait(between, 6, over(0, 0, 80));
    expect(between.sheep.filter((s) => s.head > 0.6).length).toBeGreaterThan(fold.count / 2);
    expect(fastest(between)).toBeLessThan(1.2);
  });

  it('never leaves its own land, and never stands in anything or in one another, however long it is chased', () => {
    const f = gather(fold);
    const posts = [
      { x: fold.x + 20, z: fold.z, r: 2 },
      { x: fold.x - 12, z: fold.z + 9, r: 5 },
    ];
    for (let k = 0; k < 1800; k++) {
      const t = k * DT;
      live(f, DT, over(70 * Math.sin(t * 0.31), 40 * Math.cos(t * 0.47), 8), posts);
      for (const s of f.sheep) {
        const { u, v } = toPlots(s.x, s.z);
        expect(u).toBeGreaterThan(fold.u0 - 0.05);
        expect(u).toBeLessThan(fold.u1 + 0.05);
        expect(v).toBeGreaterThan(fold.v0 - 0.05);
        expect(v).toBeLessThan(fold.v1 + 0.05);
        for (const p of posts) expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(p.r - 0.3);
        expect(Math.hypot(s.x - s.px, s.z - s.pz)).toBeLessThan(1.6);
      }
    }
    let least = Infinity;
    for (const a of f.sheep)
      for (const b of f.sheep) if (a !== b) least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z));
    expect(least).toBeGreaterThan(0.35);
  });

  it('is the same flock in every game', () => {
    const [a, b] = [gather(fold), gather(fold)];
    for (const f of [a, b]) wait(f, 30, over(10, 20, 20));
    expect(a).toEqual(b);
  });
});
