import { describe, expect, it } from 'vitest';
import { EYE, HOOF, shape } from './shape.ts';

describe('the shape of a sheep', () => {
  it.each([0, 1, 2] as const)('is closed and stands on the ground: %i', (fine) => {
    const { position, normal, skin, leg, index } = shape(fine);
    const n = position.length / 3;
    expect([normal.length / 3, skin.length / 4, leg.length / 4]).toEqual([n, n, n]);
    expect(Math.max(...index)).toBe(n - 1);
    const heights = Array.from({ length: n }, (_, i) => position[i * 3 + 1]!);
    expect(Math.min(...heights)).toBeCloseTo(0, 1);
    expect(Math.max(...heights)).toBeGreaterThan(0.95);
    expect(Math.max(...heights)).toBeLessThan(1.1);
    expect(Array.from({ length: n }, (_, i) => skin[i * 4]!)).toContain(HOOF);

    // Every edge is shared by two faces that run along it in opposite directions: no holes, and nothing inside out.
    const edges = new Map<string, number>();
    for (let i = 0; i < index.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [index[i + k]!, index[i + ((k + 1) % 3)]!];
        const key = a < b ? `${a} ${b}` : `${b} ${a}`;
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
    expect([...edges.values()].every((v) => v === 0)).toBe(true);

    // What it is made of is outside of nothing: its volume is that of a sheep, and not less than nothing.
    let volume = 0;
    const at = (i: number): readonly [number, number, number] => [
      position[i * 3]!,
      position[i * 3 + 1]!,
      position[i * 3 + 2]!,
    ];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(index[i]!), at(index[i + 1]!), at(index[i + 2]!)];
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
    expect(volume).toBeGreaterThan(0.1);
    expect(volume).toBeLessThan(0.3);
  });

  it('costs less the further away it is', () => {
    const faces = ([0, 1, 2] as const).map((fine) => shape(fine).index.length / 3);
    expect(faces[0]).toBeLessThan(200);
    expect(faces[1]).toBeLessThan(800);
    expect(faces[2]).toBeLessThan(1500);
    expect(Array.from(shape(0).skin.filter((_, i) => i % 4 === 0))).not.toContain(EYE);
  });
});
