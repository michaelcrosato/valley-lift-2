import { clamp, smoothstep } from '#kernel/index.ts';
import { FRONT_LINE } from './layout.ts';

/** How close the war has come: 1 on the front line, 0 some 600 m from it. */
export const war = (x: number, z: number): number => {
  const { x0, z0, x1, z1 } = FRONT_LINE;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1);
  return 1 - smoothstep(140, 620, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
};
