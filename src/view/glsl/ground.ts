import { DITCH, ROAD_HALF, RUT, WAY_STEPS, WHEELS } from '#world/ways.ts';
import { SHORT } from '#world/yard.ts';

/**
 * Layers of ground, chosen by the masks and by how steep and high it is. Each layer is a scan with height, so grass
 * thins out into gravel stone by stone instead of fading.
 */
const n = (v: number): string => v.toFixed(3);

export const GROUND_GLSL = /* glsl */ `
#define ROAD_HALF ${n(ROAD_HALF)}
#define DITCH ${n(DITCH)}
#define WHEELS ${n(WHEELS)}
#define RUT ${n(RUT)}
#define WAY_STEPS ${n(WAY_STEPS)}
#define SHORT ${n(SHORT)}
uniform sampler2DArray uGroundColour, uGroundShape;
#define MEADOW 0
#define DRY 1
#define FOREST 2
#define DIRT 3
#define GRAVEL 4
#define ROCK 5
#define SCREE 6
#define SNOW 7
#define FIELD 8
const float TILE[9] = float[9](2.6, 3.0, 2.6, 3.0, 2.6, 7.0, 5.0, 4.0, 4.0);
vec3 groundMean(int i) { return textureLod(uGroundColour, vec3(0.5, 0.5, float(i)), 12.0).rgb; }

struct Ground {
  float w[9];      // how much of each layer lies here
  vec4 mask, tint;
  float wet;       // puddles and spills
  float kept;      // grass trodden or cut short, 0 to 1. Above 1.1 something lies on it
  float packed;    // pressed flat by wheels
};

uniform sampler2D uWays, uYard;
uniform vec3 uYardAt;   // north-west corner of the ground painted in detail, and 1 / its side

/** Roads and tracks, drawn from the distance to their middle. 'foot' is the size of a pixel on the ground in metres. */
void waysAt(vec2 xz, vec2 uv, float foot, float rough, inout Ground g, out float road, out float ruts) {
  vec4 way = texture(uWays, uv);
  road = ruts = 0.0;
  if (way.a < 0.02) return;
  float here = smoothstep(0.25, 0.75, way.a), wander = (rough - 0.5);
  vec3 off = (way.rgb * 255.0 - 127.5) / WAY_STEPS;

  float r = abs(off.r);
  float edge = foot * 0.5 + 0.35;
  road = here * smoothstep(ROAD_HALF + edge, ROAD_HALF - edge, r + wander * 1.1);
  // Wheels keep two lines clean and push the loose stones to the middle and the sides.
  float lines = smoothstep(0.62 + foot, 0.2, abs(r - 1.12) + wander * 0.4);
  g.packed = max(g.packed, road * lines);
  // A ditch on either side stays wet, and the grass there is kept off the road.
  g.wet = max(g.wet, here * smoothstep(1.0, 0.2, abs(r - DITCH) + wander * 0.8) * 0.4 * step(foot, 1.0));
  g.kept = max(g.kept, here * smoothstep(ROAD_HALF + 2.6, ROAD_HALF + 0.6, r + wander * 1.6) * 0.8);

  for (int k = 0; k < 2; k++) {
    float t = abs(k == 0 ? off.g : off.b);
    float rut = smoothstep(RUT * 1.9 + foot * 0.5, RUT * 0.6, abs(t - WHEELS) + wander * 0.26) * min(1.0, 1.0 / (0.6 + foot));
    ruts = max(ruts, here * max(rut, 0.35 * smoothstep(1.7, 1.0, t + wander)));
    g.packed = max(g.packed, here * rut);
    g.wet = max(g.wet, here * rut * smoothstep(0.62, 0.8, texture(uNoise, xz / 31.0 + 0.2).g) * step(foot, 1.0));
    g.kept = max(g.kept, here * smoothstep(2.6, 1.3, t + wander) * mix(0.5, 1.0, rut));
  }
  ruts *= 1.0 - road;
}

/** What lies at a spot. Pass 0 for 'foot' where there are no pixels. */
Ground groundAt(vec3 p, vec2 slope, float foot) {
  Ground g;
  vec2 uv = landUv(p.xz);
  g.mask = texture(uMasks, uv);
  g.tint = texture(uTint, uv);
  g.wet = g.kept = g.packed = 0.0;
  float n1 = texture(uNoise, p.xz / 61.0).r, n2 = texture(uNoise, p.xz / 13.7 + 0.3).g, n3 = texture(uNoise, p.xz / 340.0 + 0.7).r;
  float n4 = texture(uNoise, p.xz / 5.3 + 0.1).b;
  float steep = length(slope);

  // Around the nearest place there is a finer map of what people did to the ground.
  float bare = 0.0, laid = 0.0;
  vec2 yuv = (p.xz - uYardAt.xy) * uYardAt.z, yo = abs(yuv - 0.5);
  if (uYardAt.z > 0.0 && max(yo.x, yo.y) < 0.5) {
    vec4 y = texture(uYard, yuv);
    float in_ = smoothstep(0.5, 0.46, max(yo.x, yo.y));
    bare = smoothstep(0.22, 0.7, y.r + (n4 - 0.5) * 0.3) * in_;
    laid = smoothstep(0.25, 0.65, y.g + (n4 - 0.5) * 0.3) * in_;
    g.wet = smoothstep(0.35, 0.8, y.b + (n4 - 0.5) * 0.25) * in_;
    g.kept = y.a / SHORT * in_;
    g.mask.g *= 1.0 - in_;
    g.mask.b *= 1.0 - in_;
  }
  float road, ruts;
  waysAt(p.xz, uv, foot, n4, g, road, ruts);

  // From the top layer down. Each takes its share of what the ones above have left.
  for (int i = 0; i < 9; i++) g.w[i] = 0.0;
  float left = 1.0;
  #define LAY(i, a) { float c = sat(a) * left; g.w[i] += c; left -= c; }
  LAY(SNOW, smoothstep(690.0, 830.0, p.y + (n1 - 0.5) * 150.0 + (n2 - 0.5) * 60.0 - steep * 130.0 + slope.y * 60.0) * smoothstep(1.35, 0.85, steep));
  LAY(ROCK, smoothstep(0.7, 0.98, steep + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.16));
  LAY(DIRT, road * g.packed * 0.55);
  LAY(GRAVEL, max(road, laid));
  LAY(DIRT, max(max(ruts, bare), smoothstep(0.3, 0.62, g.mask.g + (n2 - 0.5) * 0.5)));
  LAY(SCREE, smoothstep(0.35, 0.7, g.mask.a + (n2 - 0.5) * 0.5));
  LAY(GRAVEL, smoothstep(0.3, 0.6, g.mask.b + (n2 - 0.5) * 0.4));
  LAY(FOREST, smoothstep(0.22, 0.6, g.mask.r + (n2 - 0.5) * 0.35));
  float farmed = smoothstep(0.35, 0.65, g.tint.b + (n2 - 0.5) * 0.3), crop = g.tint.a;
  LAY(DRY, farmed * smoothstep(0.76, 0.8, crop) * (1.0 - smoothstep(0.86, 0.9, crop)));
  LAY(DIRT, farmed * smoothstep(0.86, 0.9, crop) * 0.92);
  LAY(FIELD, farmed * smoothstep(0.42, 0.46, crop) * (1.0 - smoothstep(0.76, 0.8, crop)));
  float dry = 0.42 + (n3 - 0.5) * 1.1 + (n1 - 0.5) * 0.5 - g.tint.g * 0.42 + smoothstep(140.0, 460.0, p.y) * 0.6 + (slope.y - slope.x) * 0.35;
  LAY(DRY, smoothstep(0.25, 0.75, dry));
  g.w[MEADOW] = left;
  return g;
}

/** The colour of the ground from far away: what grass and distant hills tint themselves with. */
vec3 groundTone(Ground g) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 9; i++) if (g.w[i] > 0.02) c += g.w[i] * groundMean(i);
  return c;
}
float groundPatch(vec2 xz) {
  float a = texture(uNoise, xz / 27.0).g, b = texture(uNoise, xz / 173.0).r, c = texture(uNoise, xz / 1130.0 + 0.4).r;
  return 0.70 + 0.2 * a + 0.24 * b + 0.18 * c;
}
`;
