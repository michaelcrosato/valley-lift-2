import { addScaled3, dot3, set3, vec3, rotate3, add3 } from '#kernel/index.ts';
import type { GroundService } from '#features/ground/api.ts';
import { push, speedAt, type BodyData } from '#features/physics/api.ts';
import type { Airframe, CraftData } from '../api.ts';

export interface Footing {
  /** Newtons the ground carries. */
  load: number;
  /** How many skid points touch. */
  touching: number;
  /** Fastest any point met the ground this tick, straight into it and along it, m/s. */
  into: number;
  drift: number;
  /** How hard all that turns it over to the right, N m. */
  tips: number;
}

const at = vec3();
const v = vec3();
const n = vec3();
const f = vec3();

/**
 * Skids are springs with grip, not hard shapes, so weight settles onto them. Each point remembers where it first
 * touched and is held there until it is pushed harder than friction can resist.
 */
export const stepSkids = (
  a: Airframe,
  c: CraftData,
  b: BodyData,
  ground: GroundService,
  out: Footing,
): void => {
  out.load = 0;
  out.touching = 0;
  out.into = 0;
  out.drift = 0;
  out.tips = 0;
  const { spring, damper, grip } = a.skids;
  a.skids.points.forEach((p, i) => {
    const s = c.skids[i]!;
    add3(at, rotate3(at, b.q, p), b.p);
    const earth = ground.height(at.x, at.z, at.y);
    const depth = earth - at.y;
    if (depth <= 0) {
      s.on = false;
      s.sink = 0;
      return;
    }
    ground.normal(n, at.x, at.z, at.y);
    speedAt(v, b, at);
    const vn = dot3(v, n);
    if (!s.on) {
      out.into = Math.max(out.into, -vn);
      out.drift = Math.max(out.drift, Math.hypot(v.x, v.z));
      s.on = true;
      s.x = at.x;
      s.z = at.z;
    }
    const sink = depth * n.y;
    s.sink = sink;
    // Stiffer the further it is pressed, so a hard landing does not go straight through.
    let press = Math.max(0, spring * sink * (1 + sink * 6) - damper * vn);
    // The skids of a wreck fold, and what has folded does not spring back.
    if (c.wrecked && vn > 0) press *= 0.1;
    set3(f, n.x * press, n.y * press, n.z * press);
    // Held to the spot where it touched.
    let px = -(at.x - s.x) * spring * 0.8 - (v.x - n.x * vn) * damper * 0.7;
    let pz = -(at.z - s.z) * spring * 0.8 - (v.z - n.z * vn) * damper * 0.7;
    const pull = Math.hypot(px, pz);
    const most = grip * press;
    if (pull > most) {
      const k = most / Math.max(pull, 1e-6);
      px *= k;
      pz *= k;
      // It slides: the spot comes along.
      s.x = at.x + (px / (spring * 0.8)) * 0.9;
      s.z = at.z + (pz / (spring * 0.8)) * 0.9;
    }
    f.x += px;
    f.z += pz;
    push(b, f, at);
    out.load += press;
    out.tips -= press * p.x;
    out.touching++;
  });
};

/** Lowest point of the skids above the ground. */
export const clearance = (a: Airframe, b: BodyData, ground: GroundService): number => {
  let low = Infinity;
  for (const p of a.skids.points) {
    rotate3(at, b.q, p);
    addScaled3(at, at, b.p, 1);
    low = Math.min(low, at.y - ground.top(at.x, at.z, at.y));
  }
  return low;
};
