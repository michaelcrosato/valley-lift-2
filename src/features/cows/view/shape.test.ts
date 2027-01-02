import { describe, expect, it } from 'vitest';
import { BELL, EYE, HIDE, HOOF, RINGS, shape, UDDER } from './shape.ts';

type Point = readonly [x: number, y: number, z: number];

describe('the shape of a cow', () => {
  it.each([0, 1, 2] as const)('is closed, stands on four feet and weighs something: %i', (fine) => {
    const { position, normal, skin, leg, index } = shape(fine);
    const n = position.length / 3;
    expect([normal.length / 3, skin.length / 4, leg.length / 4]).toEqual([n, n, n]);
    expect(Math.max(...index)).toBe(n - 1);
    const at = (i: number): Point => [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!];
    const heights = Array.from({ length: n }, (_, i) => at(i)[1]);
    expect(Math.min(...heights)).toBeCloseTo(0, 2);
    expect(Math.max(...heights)).toBeGreaterThan(1.45);
    expect(Math.max(...heights)).toBeLessThan(1.6);

    // One hoof in each corner.
    const hooves = Array.from({ length: n }, (_, i) => i).filter((i) => skin[i * 4] === HOOF);
    const corners = new Set(hooves.map((i) => `${Math.sign(at(i)[0])} ${Math.sign(at(i)[2])}`));
    expect(corners.size).toBe(4);

    // Every edge is shared by two faces that run along it in opposite directions: no holes, and nothing inside out.
    const edges = new Map<string, number>();
    for (let i = 0; i < index.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [index[i + k]!, index[i + ((k + 1) % 3)]!];
        const key = a < b ? `${a} ${b}` : `${b} ${a}`;
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
    expect([...edges.values()].every((v) => v === 0)).toBe(true);

    // A cow of half a ton fills about half a cubic metre.
    let volume = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(index[i]!), at(index[i + 1]!), at(index[i + 2]!)];
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
    expect(volume).toBeGreaterThan(0.38);
    expect(volume).toBeLessThan(0.65);
  });

  it('costs less the further away she is, and keeps her udder to the last', () => {
    const shapes = ([0, 1, 2] as const).map(shape);
    const faces = shapes.map(({ index }) => index.length / 3);
    expect(faces[0]).toBeLessThan(350);
    expect(faces[1]).toBeLessThan(1800);
    expect(faces[2]).toBeLessThan(4000);
    const kinds = shapes.map(({ skin }) => new Set(skin.filter((_, i) => i % 4 === 0)));
    for (const k of kinds) expect([...k]).toEqual(expect.arrayContaining([UDDER, HIDE, HOOF]));
    expect(kinds[0]).not.toContain(EYE);
    expect(kinds[2]).toContain(EYE);
  });

  it('wears her bell under her throat, where the picture hangs it', () => {
    const { position, skin } = shape(2);
    const bell = Array.from({ length: skin.length / 4 }, (_, i) => i).filter((i) => skin[i * 4] === BELL);
    const tops = bell.map((i) => position[i * 3 + 1]!);
    const fore = bell.map((i) => position[i * 3 + 2]!);
    expect(Math.max(...tops) - RINGS[0]).toBeCloseTo(0.02, 2);
    expect((Math.min(...fore) + Math.max(...fore)) / 2).toBeCloseTo(RINGS[1], 2);
  });
});
