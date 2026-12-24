import { clamp, smoothstep, type Vec3 } from '#kernel/index.ts';
import { HOUR } from '#features/clock/api.ts';

/** A shower from its first drops to its last, decided before it begins. */
export interface Shower {
  /** When it begins, in hours since the midnight before the first morning, and how many hours it lasts. */
  readonly from: number;
  readonly lasts: number;
  /** Where the middle of it is then, and how it travels, in metres a second of play. */
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
  /** Metres from the middle to the edge at its widest, and how hard it rains in the middle then, 0 to 1. */
  readonly wide: number;
  readonly hard: number;
}

/** One as it is at a moment, on the ground. The cloud it falls from is ahead of it. */
export interface Rain {
  x: number;
  z: number;
  readonly vx: number;
  readonly vz: number;
  wide: number;
  hard: number;
}

/** Shares of its life in which it gathers and in which it dies away. */
const GATHERS = 0.24;
const DIES = 0.32;

/** What there is of a shower at an hour, or nothing. */
export const rainFrom = (s: Shower, hours: number): Rain | undefined => {
  const age = (hours - s.from) / s.lasts;
  if (age <= 0 || age >= 1) return undefined;
  const full = smoothstep(0, GATHERS, age) * (1 - smoothstep(1 - DIES, 1, age));
  if (full < 0.005) return undefined;
  const gone = (hours - s.from) * HOUR;
  return {
    x: s.x + s.vx * gone,
    z: s.z + s.vz * gone,
    vx: s.vx,
    vz: s.vz,
    wide: s.wide * (0.55 + 0.45 * full),
    hard: s.hard * full,
  };
};

/**
 * How hard one shower rains on a spot, 0 to 1. It is not round: its edge bulges and has bays. The same sum as `rainOf` in
 * src/view/glsl/common.ts.
 */
export const rainOf = (r: Rain, x: number, z: number): number => {
  const dx = (x - r.x) / r.wide;
  const dz = (z - r.z) / r.wide;
  const ex = dx + 0.14 * Math.sin(dz * 3.1 + 1.3);
  const ez = dz + 0.14 * Math.sin(dx * 2.7 + 0.4);
  return r.hard * (1 - smoothstep(0.5, 1, Math.hypot(ex, ez)));
};

/** How fast air comes down in the middle of the hardest rain, and how fast it leaves over the ground, m/s. */
const SINKS = 3.6;
const LEAVES = 7;
/** The layer over the ground in which it leaves, in metres. */
const LAYER = 130;

/**
 * Rain takes air down with it. Below the shower it has to go somewhere, so it runs out over the ground on all sides, and
 * where it meets the air outside it tumbles. Adds the wind to `out` and returns how rough it is, 0 to 1.
 */
export const burst = (out: Vec3, r: Rain, x: number, up: number, z: number): number => {
  const dx = x - r.x;
  const dz = z - r.z;
  const away = Math.hypot(dx, dz);
  const d = away / r.wide;
  if (d > 1.7) return 0;
  out.y -= r.hard * SINKS * (1 - smoothstep(0.3, 0.95, d)) * (1 - Math.exp(-up / 90));
  const leaves =
    r.hard * LEAVES * smoothstep(0, 0.75, d) * (1 - smoothstep(0.95, 1.6, d)) * Math.exp(-up / LAYER);
  const k = leaves / Math.max(1, away);
  out.x += dx * k;
  out.z += dz * k;
  const front = Math.exp(-(((d - 1.15) / 0.22) ** 2)) * Math.exp(-up / (1.6 * LAYER));
  return r.hard * clamp(0.3 * (1 - smoothstep(0.8, 1.1, d)) + 0.5 * front, 0, 1);
};
