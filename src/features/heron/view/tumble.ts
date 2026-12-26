/** How something light and flat flies, falls, bounces and comes to lie. Only for the picture: the game never asks. */
import { Quaternion, Vector3 } from 'three';

export interface Loose {
  readonly p: Vector3;
  readonly v: Vector3;
  readonly q: Quaternion;
  readonly w: Vector3;
  /** Half its width and half its length, metres. */
  readonly wide: number;
  readonly long: number;
  /** How fast it falls when the air holds it, m/s. */
  readonly falls: number;
  /** Seconds it has hardly moved. It stops for good after a moment of that. */
  still: number;
}

const STEP = 1 / 90;
const GRAVITY = 9.81;
/** Seconds of hardly moving before it lies still. */
export const LIES = 0.35;
const BOUNCE = 0.18;
const GRIP = 0.7;
const UP = new Vector3(0, 1, 0);

const r = new Vector3();
const n = new Vector3();
const t = new Vector3();
const turn = new Quaternion();
const at = new Vector3();

/** Moves it on by `dt` seconds over ground of this `height`. */
export const tumble = (b: Loose, dt: number, height: (x: number, z: number, y: number) => number): void => {
  for (let left = Math.min(dt, 0.5); left > 1e-6 && b.still < LIES; left -= STEP)
    step(b, Math.min(left, STEP), height);
};

const step = (b: Loose, h: number, height: (x: number, z: number, y: number) => number): void => {
  const { p, v, q, w } = b;
  v.y -= GRAVITY * h;
  v.multiplyScalar(1 / (1 + (GRAVITY / (b.falls * b.falls)) * v.length() * h));
  // Flat things slow their turning in the air, light ones more.
  w.multiplyScalar(Math.exp((-6 / b.falls) * h));
  p.addScaledVector(v, h);
  turn.set(w.x * 0.5 * h, w.y * 0.5 * h, w.z * 0.5 * h, 0).multiply(q);
  q.set(q.x + turn.x, q.y + turn.y, q.z + turn.z, q.w + turn.w).normalize();

  // Its mass counts as 1, so only its size decides how hard it is to turn.
  const inertia = Math.max(b.long * b.long, b.wide * b.wide) / 3;
  let touching = 0;
  let deep = 0;
  for (let i = 0; i < 4; i++) {
    r.set(
      i === 0 ? b.wide : i === 1 ? -b.wide : 0,
      0,
      i === 2 ? b.long : i === 3 ? -b.long : 0,
    ).applyQuaternion(q);
    at.addVectors(p, r);
    const into = height(at.x, at.z, at.y) + 0.03 - at.y;
    if (into <= 0) continue;
    touching++;
    deep = Math.max(deep, into);
    // How fast this corner goes: straight into the ground, and along it.
    n.crossVectors(w, r).add(v);
    if (n.y < 0) {
      t.crossVectors(r, UP);
      const push = (-(1 + (n.y < -1 ? BOUNCE : 0)) * n.y) / (1 + t.lengthSq() / inertia);
      v.y += push;
      w.addScaledVector(t, push / inertia);
      const along = Math.hypot(n.x, n.z);
      if (along > 1e-4) {
        const hold = Math.min(GRIP * push, along / (1 + r.lengthSq() / inertia)) / along;
        t.set(-n.x * hold, 0, -n.z * hold);
        v.add(t);
        w.addScaledVector(n.crossVectors(r, t), 1 / inertia);
      }
    }
  }
  if (deep > 0) p.y += Math.min(deep, 0.5) * 0.35;
  if (touching > 0) w.multiplyScalar(Math.exp(-5 * h));
  b.still = touching > 1 && v.lengthSq() + w.lengthSq() * inertia < 0.06 ? b.still + h : 0;
};
