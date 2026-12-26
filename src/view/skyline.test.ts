import { Vector3, type DataTexture } from 'three';
import { describe, expect, it } from 'vitest';
import { TAU } from '#kernel/index.ts';
import { Skyline } from './skyline.ts';
import type { Uniforms } from './pass.ts';

/** Flat land with a ridge 100 m high along its east side, 500 m from the middle, and a wood to the south from 60 m on. */
const land = {
  height: (x: number): number => (x > 480 ? 100 : 0),
  mask: (_: number, x: number, z: number): number => (z > 60 && Math.abs(x) < z / 2 ? 1 : 0),
};
const EAST = TAU / 4;

describe('skyline', () => {
  it('reaches as high as what stands there', () => {
    const s = new Skyline(land, {});
    expect(s.look(new Vector3(0, 2, 0), 0)).toBe(true);
    expect(s.reaches(EAST)).toBeCloseTo(98 / Math.hypot(98, 500), 1);
    expect(s.reaches(EAST * 2)).toBeCloseTo(15 / Math.hypot(15, 77), 2);
    expect(s.reaches(0)).toBe(0);
    expect(s.reaches(EAST * 3)).toBe(0);
  });

  it('follows without a jolt in flight, and at once when the eye is somewhere else', () => {
    const s = new Skyline(land, {});
    s.look(new Vector3(0, 2, 0), 0);
    const low = s.reaches(EAST);
    for (let i = 0; i < 8; i++) expect(s.look(new Vector3(i * 0.8, 90, 0), 1 / 60)).toBe(false);
    expect(s.reaches(EAST)).toBeLessThan(low);
    expect(s.reaches(EAST)).toBeGreaterThan(low * 0.4);
    expect(s.look(new Vector3(0, 90, 300), 1 / 60)).toBe(true);
    expect(s.reaches(EAST)).toBeCloseTo(10 / 500, 2);
  });

  it('hands the shaders one row that goes all the way round', () => {
    const uniforms: Uniforms = {};
    new Skyline(land, uniforms).look(new Vector3(0, 2, 0), 0);
    const { image } = uniforms.uSkyline!.value as DataTexture;
    const { data, width } = image as { data: Uint8Array; width: number };
    expect(data.length).toBe(width * 2);
    // The first is a little south of east, as atan(z, x) begins there.
    expect(data[0]!).toBeGreaterThan(40);
    expect(data[width]!).toBe(0);
  });
});
