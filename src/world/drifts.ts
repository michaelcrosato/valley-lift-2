import { hash2, smoothstep } from '#kernel/index.ts';
import { float } from './glsl.ts';
import { noiseAt } from './noise.ts';
import type { Site } from './site.ts';

/**
 * Wild flowers. Settlements in this valley are named after what grows around them, in a ring: not where people walk, and
 * less the further you get. It comes up in swathes that show from the air, and each is made of drifts a few steps wide.
 *
 * Which spots suit it is worked out here for the stalks and in the same steps in the shader below, which colours the
 * ground with them from further off than stalks are drawn.
 */
const SWATHE = 190;
const SWATHES = [0.45, 0.66] as const;
const DRIFT = 31;
const DRIFTS = [0.38, 0.72] as const;
/** How much of a swathe its drifts cover, on average. The noise is spread evenly from 0 to 1. */
const COVER = 1 - (DRIFTS[0] + DRIFTS[1]) / 2;
/** The ring starts and ends softly: shares of the nearest and the furthest distance. */
const INNER = [0.76, 1.3] as const;
const OUTER = [1, 0.32] as const;

/** How thick they stand at a spot, 0 to 1. */
export const flowersAt = (site: Site, x: number, z: number): number => {
  const f = site.flower;
  if (!f) return 0;
  const home = Math.hypot(x - site.x, z - site.z);
  if (home > f.to || home < f.from * INNER[0]) return 0;
  return (
    smoothstep(f.to * OUTER[0], f.to * OUTER[1], home) *
    smoothstep(f.from * INNER[0], f.from * INNER[1], home) *
    smoothstep(SWATHES[0], SWATHES[1], noiseAt(x / SWATHE + 0.13, z / SWATHE + 0.13, 0)) *
    smoothstep(DRIFTS[0], DRIFTS[1], noiseAt(x / DRIFT + 0.61, z / DRIFT + 0.61, 1))
  );
};

/** The same in the shader. 'foot' is the size of a pixel on the ground: from far away only swathes can be told apart. */
export const DRIFTS_GLSL = /* glsl */ `
uniform vec4 uFlowerAt;               // the middle of the nearest settlement that has one, and from where to where it grows
uniform vec3 uFlowerLow, uFlowerHigh; // what its petals reflect, at the bottom of the stem and at the top
float flowersAt(vec2 xz, float foot) {
  float home = distance(xz, uFlowerAt.xy);
  if (home > uFlowerAt.w || home < uFlowerAt.z * ${float(INNER[0])}) return 0.0;
  float ring = smoothstep(uFlowerAt.w * ${float(OUTER[0])}, uFlowerAt.w * ${float(OUTER[1])}, home) * smoothstep(uFlowerAt.z * ${float(INNER[0])}, uFlowerAt.z * ${float(INNER[1])}, home);
  float swathe = smoothstep(${float(SWATHES[0])}, ${float(SWATHES[1])}, noiseOver(xz / ${float(SWATHE)} + 0.13, foot / ${float(SWATHE)}).r);
  float drift = smoothstep(${float(DRIFTS[0])}, ${float(DRIFTS[1])}, noiseOver(xz / ${float(DRIFT)} + 0.61, foot / ${float(DRIFT)}).g);
  return ring * swathe * mix(drift, ${float(COVER)}, smoothstep(0.2, 1.2, foot));
}
`;

/** Numbers for each flower: its cell east and south, and how good the ground has to be for it, 0 to 1. */
export const FLOWER_STRIDE = 3;

/** The flowers in one block of cells. Whether the ground suits each of them is left to whoever draws it. */
export const flowersIn = (
  site: Site,
  x: number,
  z: number,
  per: number,
  cell: number,
  out: number[] = [],
): number[] => {
  const f = site.flower;
  if (!f) return out;
  const side = per * cell;
  const middle = Math.hypot((x + 0.5) * side - site.x, (z + 0.5) * side - site.z);
  if (middle > f.to + side || middle < f.from * INNER[0] - side) return out;
  for (let j = z * per; j < (z + 1) * per; j++)
    for (let i = x * per; i < (x + 1) * per; i++) {
      const luck = hash2(i, j, 672);
      const thick = flowersAt(site, (i + 0.5) * cell, (j + 0.5) * cell);
      if (luck < thick) out.push(i, j, luck / thick);
    }
  return out;
};
