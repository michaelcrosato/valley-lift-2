/**
 * Layers of ground, chosen by the masks and by how steep and high it is. Each layer is a scan with height, so grass
 * thins out into gravel stone by stone instead of fading.
 */
export const GROUND_GLSL = /* glsl */ `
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

/** How much of each layer lies at a spot. */
void groundWeights(vec3 p, vec2 slope, out float w[9], out vec4 mask, out vec4 tint) {
  vec2 uv = landUv(p.xz);
  mask = texture(uMasks, uv);
  tint = texture(uTint, uv);
  float n1 = texture(uNoise, p.xz / 61.0).r, n2 = texture(uNoise, p.xz / 13.7 + 0.3).g, n3 = texture(uNoise, p.xz / 340.0 + 0.7).r;
  float steep = length(slope);
  // From the top layer down. Each takes its share of what the ones above have left.
  for (int i = 0; i < 9; i++) w[i] = 0.0;
  float left = 1.0;
  #define LAY(i, a) { float c = sat(a) * left; w[i] += c; left -= c; }
  LAY(SNOW, smoothstep(690.0, 830.0, p.y + (n1 - 0.5) * 150.0 + (n2 - 0.5) * 60.0 - steep * 130.0 + slope.y * 60.0) * smoothstep(1.35, 0.85, steep));
  LAY(ROCK, smoothstep(0.7, 0.98, steep + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.16));
  LAY(DIRT, smoothstep(0.3, 0.62, mask.g + (n2 - 0.5) * 0.5));
  LAY(SCREE, smoothstep(0.35, 0.7, mask.a + (n2 - 0.5) * 0.5));
  LAY(GRAVEL, smoothstep(0.3, 0.6, mask.b + (n2 - 0.5) * 0.4));
  LAY(FOREST, smoothstep(0.22, 0.6, mask.r + (n2 - 0.5) * 0.35));
  float farmed = smoothstep(0.35, 0.65, tint.b + (n2 - 0.5) * 0.3), crop = tint.a;
  LAY(DRY, farmed * smoothstep(0.76, 0.8, crop) * (1.0 - smoothstep(0.86, 0.9, crop)));
  LAY(DIRT, farmed * smoothstep(0.86, 0.9, crop) * 0.92);
  LAY(FIELD, farmed * smoothstep(0.42, 0.46, crop) * (1.0 - smoothstep(0.76, 0.8, crop)));
  float dry = 0.42 + (n3 - 0.5) * 1.1 + (n1 - 0.5) * 0.5 - tint.g * 0.42 + smoothstep(140.0, 460.0, p.y) * 0.6 + (slope.y - slope.x) * 0.35;
  LAY(DRY, smoothstep(0.25, 0.75, dry));
  w[MEADOW] = left;
}

/** The colour of the ground from far away: what grass and distant hills tint themselves with. */
vec3 groundTone(vec3 p, vec2 slope) {
  float w[9]; vec4 mask, tint;
  groundWeights(p, slope, w, mask, tint);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 9; i++) if (w[i] > 0.01) c += w[i] * groundMean(i);
  return c;
}
float groundPatch(vec2 xz) {
  float a = texture(uNoise, xz / 27.0).g, b = texture(uNoise, xz / 173.0).r, c = texture(uNoise, xz / 1130.0 + 0.4).r;
  return 0.70 + 0.2 * a + 0.24 * b + 0.18 * c;
}
`;
