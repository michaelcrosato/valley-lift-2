import { describe, expect, it } from 'vitest';
import type { Vector4 } from 'three';
import { Lens } from './lens.ts';

const after = (lens: Lens, seconds: number, hard: number, speed: number): Vector4 => {
  for (let t = 0; t < seconds; t += 1 / 60) lens.frame(1 / 60, hard, speed);
  return lens.uniforms.uBeads!.value as Vector4;
};

describe('water on the lens', () => {
  it('is only there when the camera is out in the rain', () => {
    const lens = new Lens();
    expect(after(lens, 5, 1, 20).x).toBe(0);
    lens.bare = true;
    // Whoever switches to it in the middle of a shower finds it wet.
    expect(after(lens, 1 / 60, 1, 20).x).toBeGreaterThan(0.9);
    lens.bare = false;
    expect(after(lens, 1 / 60, 1, 20).x).toBe(0);
  });

  it('comes with the rain, and dries sooner in the wind', () => {
    const [hover, flight] = [new Lens(), new Lens()];
    for (const [lens, speed] of [
      [hover, 0],
      [flight, 30],
    ] as const) {
      lens.bare = true;
      expect(after(lens, 1, 0, speed).x).toBe(0);
      expect(after(lens, 4, 1, speed).x).toBeGreaterThan(0.85);
    }
    expect(after(flight, 5, 0, 30).x).toBeLessThan(after(hover, 5, 0, 0).x / 2);
    expect(after(hover, 60, 0, 0).x).toBe(0);
  });

  it('is driven along by the wind of flight', () => {
    const lens = new Lens();
    lens.bare = true;
    expect(after(lens, 3, 1, 0).y).toBeLessThan(0.01);
    expect(after(lens, 3, 1, 25).y).toBeGreaterThan(0.9);
  });
});
