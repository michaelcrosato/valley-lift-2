import { smoothstep } from '#kernel/index.ts';
import { float } from './glsl.ts';
import { riverOver } from './river.ts';

/**
 * What hangs over the valley and hides things: the shape of a shower, and of the fog of a morning. The simulation and the
 * shaders work both out in the same steps, so that what one flies into is what one sees.
 */

/** The share of light that the hardest rain takes with every metre. */
export const RAIN_TAKES = 0.0055;
/** How many showers and how many holes in the fog a picture can show at once. */
export const RAINS = 3;
export const HOLES = 3;

/** One shower as it is at a moment, on the ground: metres from its middle to its edge, and how hard it rains there. */
export interface Rain {
  readonly x: number;
  readonly z: number;
  readonly wide: number;
  readonly hard: number;
}

const BULGES = 0.14;
/** How hard one shower rains on a spot, 0 to 1. It is not round: its edge bulges and has bays. */
export const rainOf = (r: Rain, x: number, z: number): number => {
  const dx = (x - r.x) / r.wide;
  const dz = (z - r.z) / r.wide;
  const ex = dx + BULGES * Math.sin(dz * 3.1 + 1.3);
  const ez = dz + BULGES * Math.sin(dx * 2.7 + 0.4);
  return r.hard * (1 - smoothstep(0.5, 1, Math.hypot(ex, ez)));
};

/** The same in the shader. */
export const RAIN_GLSL = /* glsl */ `
#define RAINS ${RAINS}
#define RAIN_TAKES ${float(RAIN_TAKES)}
uniform int uRains;
// Where the middle of each is on the ground, how wide it is, and how hard it rains there.
uniform vec4 uRain[RAINS];
float rainOf(vec4 r, vec2 xz) {
  vec2 d = (xz - r.xy) / r.z, e = d + ${float(BULGES)} * sin(d.yx * vec2(3.1, 2.7) + vec2(1.3, 0.4));
  return r.w * (1.0 - smoothstep(0.5, 1.0, length(e)));
}
float rainAt(vec2 xz) {
  float most = 0.0;
  for (int i = 0; i < RAINS; i++) if (i < uRains) most = max(most, rainOf(uRain[i], xz));
  return most;
}
`;

/** The share of light that fog takes with every metre where it is thickest. One sees a hundred and forty metres. */
export const FOG_TAKES = 0.027;
/** Metres from its top down to where it is as thick as it gets. */
export const FOG_SOFT = 9;
/** Metres across which a hole is open all the way, and to where it fades. */
export const HOLE = { open: 32, ends: 62 } as const;

/** A hole in the fog: its middle, and how many metres are gone from the top there. */
export interface Hole {
  readonly x: number;
  readonly z: number;
  readonly off: number;
}

/** Fog does not lie flat. The camp is under one of its deepest spots, and Sorrel is not. */
const lie = (x: number, z: number): number =>
  1 + 0.13 * Math.sin(x / 310 + 2.8 + 1.3 * Math.sin(z / 520)) + 0.1 * Math.sin(z / 270 - 2.4);

/** Metres above the sea to the top of fog that is so deep over the river. */
export const fogLevel = (deep: number, holes: readonly Hole[], x: number, z: number): number => {
  let off = 0;
  for (const h of holes) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d < HOLE.ends) off = Math.max(off, h.off * smoothstep(HOLE.ends, HOLE.open, d));
  }
  return riverOver(x, z) + deep * lie(x, z) - off;
};

/** The same in the shader. Needs `riverLevel` before it. */
export const FOG_GLSL = /* glsl */ `
#define HOLES ${HOLES}
#define FOG_TAKES ${float(FOG_TAKES)}
#define FOG_SOFT ${float(FOG_SOFT)}
// Metres from the river to its top, 0 for none, and how thick it is, 0 to 1. Then how far its waves have drifted.
uniform vec4 uFog;
// Where rotors have opened it: the spot, and how many metres are gone from the top there.
uniform vec3 uHoles[HOLES];
uniform int uHoled;
float fogLie(vec2 xz) { return 1.0 + 0.13 * sin(xz.x / 310.0 + 2.8 + 1.3 * sin(xz.y / 520.0)) + 0.1 * sin(xz.y / 270.0 - 2.4); }
// Metres that rotors have taken off its top.
float fogOpen(vec2 xz) {
  float off = 0.0;
  for (int i = 0; i < HOLES; i++) if (i < uHoled) off = max(off, uHoles[i].z * smoothstep(${float(HOLE.ends)}, ${float(HOLE.open)}, distance(xz, uHoles[i].xy)));
  return off;
}
// Metres above the sea to its top, without the waves that go over it.
float fogLevel(vec2 xz) { return riverLevel(xz) + uFog.x * fogLie(xz) - fogOpen(xz); }
`;
