import { describe, expect, it } from 'vitest';
import {
  damp,
  fbm2,
  headingToQuat,
  nlerpQ,
  noise1,
  quat,
  quatToHeading,
  rotate3,
  stickCurve,
  unrotate3,
  vec3,
  wrapAngle,
} from '#kernel/index.ts';

describe('directions', () => {
  it('faces north with no rotation and turns clockwise with heading', () => {
    const f = rotate3(vec3(), headingToQuat(Math.PI / 2), vec3(0, 0, -1));
    expect(f.x).toBeCloseTo(1);
    expect(f.z).toBeCloseTo(0);
    for (const h of [-3, -1, 0, 0.5, 2.9]) expect(quatToHeading(headingToQuat(h))).toBeCloseTo(h);
  });

  it('unrotate undoes rotate', () => {
    const q = nlerpQ(quat(), quat(0.3, 0.5, -0.2, 0.8), quat(0.3, 0.5, -0.2, 0.8), 1);
    const v = unrotate3(vec3(), q, rotate3(vec3(), q, vec3(1, 2, 3)));
    expect(v.x).toBeCloseTo(1);
    expect(v.y).toBeCloseTo(2);
    expect(v.z).toBeCloseTo(3);
  });

  it('wraps angles', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(-Math.PI);
    expect(wrapAngle(-3.5)).toBeCloseTo(-3.5 + Math.PI * 2);
  });
});

describe('smoothing', () => {
  it('damp lands in the same place at any frame rate', () => {
    let slow = 0;
    let fast = 0;
    for (let i = 0; i < 30; i++) slow = damp(slow, 1, 3, 1 / 30);
    for (let i = 0; i < 144; i++) fast = damp(fast, 1, 3, 1 / 144);
    expect(slow).toBeCloseTo(fast, 6);
  });

  it('the stick curve ignores drift, stays smooth and reaches the ends', () => {
    expect(stickCurve(0.08, 0.1, 0.5)).toBe(0);
    expect(stickCurve(1, 0.1, 0.5)).toBeCloseTo(1);
    expect(stickCurve(-1, 0.1, 0.5)).toBeCloseTo(-1);
    expect(stickCurve(0.5, 0.1, 0.5)).toBeLessThan(0.45);
  });
});

describe('noise', () => {
  it('repeats exactly, stays in range and is centred', () => {
    let sum = 0;
    for (let i = 0; i < 4000; i++) {
      const v = fbm2(i * 0.37, i * 0.11, 4, 3);
      expect(Math.abs(v)).toBeLessThanOrEqual(1.2);
      sum += v;
    }
    expect(Math.abs(sum / 4000)).toBeLessThan(0.08);
    expect(fbm2(1.5, 2.5, 3, 9)).toBe(fbm2(1.5, 2.5, 3, 9));
    expect(noise1(2.4, 5)).not.toBe(noise1(2.4, 6));
  });
});
