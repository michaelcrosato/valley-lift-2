/** Small number helpers shared by the simulation and the picture. */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where v sits between a and b, clamped to 0..1. */
export const unlerp = (a: number, b: number, v: number): number => clamp01((v - a) / (b - a));

export const smoothstep = (a: number, b: number, v: number): number => {
  const t = unlerp(a, b, v);
  return t * t * (3 - 2 * t);
};

/**
 * Moves toward a target by the same share per second at any frame rate. `rate` is how many time constants pass in
 * a second: 1 is lazy, 10 is snappy.
 */
export const damp = (from: number, to: number, rate: number, dt: number): number =>
  to + (from - to) * Math.exp(-rate * dt);

/** Moves toward a target at a fixed speed. */
export const approach = (from: number, to: number, step: number): number =>
  from < to ? Math.min(from + step, to) : Math.max(from - step, to);

/** Wraps an angle to -PI..PI. */
export const wrapAngle = (a: number): number => {
  const t = (a + Math.PI) % TAU;
  return (t < 0 ? t + TAU : t) - Math.PI;
};

/** Moves an angle toward another the short way round. */
export const dampAngle = (from: number, to: number, rate: number, dt: number): number =>
  from + wrapAngle(to - from) * (1 - Math.exp(-rate * dt));

/** Ignores small stick movement near the centre, then eases in so fine corrections are easy. */
export const stickCurve = (v: number, deadzone: number, expo: number): number => {
  const m = Math.abs(v);
  if (m <= deadzone) return 0;
  const t = Math.min(1, (m - deadzone) / (1 - deadzone));
  return Math.sign(v) * (t * (1 - expo) + t * t * t * expo);
};
