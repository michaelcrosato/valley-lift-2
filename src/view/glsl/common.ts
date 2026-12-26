import { FOG_GLSL, RAIN_GLSL } from '#world/weather.ts';
import { ROOFS } from '../wet.ts';

/**
 * Shader code every world material shares: numbers, noise, the land, light and air. Included through `world()` in
 * materials.ts, so a new material gets shadows, haze and mist without asking for them.
 *
 * Light is measured so that the sun above the air has an irradiance of pi. A white wall facing it would then have a
 * radiance of 1.
 */
export const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler3D;
precision highp sampler2DShadow;
#define PI 3.14159265359
// Height of the flat undersides of the clouds.
#define CLOUD_BASE 1500.0
#define sat(x) clamp(x, 0.0, 1.0)
// A direction as a spot on a square, and back.
vec2 octUv(vec3 d) {
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 p = d.xz;
  if (d.y < 0.0) p = (1.0 - abs(p.yx)) * vec2(p.x >= 0.0 ? 1.0 : -1.0, p.y >= 0.0 ? 1.0 : -1.0);
  return p * 0.5 + 0.5;
}
vec3 octDir(vec2 uv) {
  vec2 p = uv * 2.0 - 1.0;
  vec3 d = vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y);
  if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
  return normalize(d);
}
`;

export const NOISE = /* glsl */ `
uniform sampler2D uNoise;
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
vec3 hash32(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
// Even, unpatterned dither. Interleaved gradient noise.
float dither(vec2 px) { return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }
`;

/** Where the ground is, what covers it, and how high the river stands. Mirrored beyond the edge of the map. */
export const LAND = /* glsl */ `
#define LAND_SIZE 8192.0
#define LAND_N 2048
uniform sampler2D uHeight;
uniform sampler2D uSlope;
uniform sampler2D uMasks;
uniform sampler2D uTint;
uniform sampler2D uLevel;
int mirrorIndex(int i) {
  int k = ((i % (2 * LAND_N)) + 2 * LAND_N) % (2 * LAND_N);
  return k < LAND_N ? k : 2 * LAND_N - 1 - k;
}
float landTexel(ivec2 i) { return texelFetch(uHeight, ivec2(mirrorIndex(i.x), mirrorIndex(i.y)), 0).r; }
float landHeight(vec2 xz) {
  vec2 q = (xz + LAND_SIZE * 0.5) / LAND_SIZE * float(LAND_N) - 0.5;
  ivec2 i = ivec2(floor(q));
  vec2 f = q - vec2(i);
  return mix(mix(landTexel(i), landTexel(i + ivec2(1, 0)), f.x), mix(landTexel(i + ivec2(0, 1)), landTexel(i + ivec2(1, 1)), f.x), f.y);
}
vec2 landUv(vec2 xz) { return xz / LAND_SIZE + 0.5; }
// Far away the land is drawn in larger and larger triangles, and lower on its ridges than it is. This is how high it is
// drawn, so that whatever stands there does not float. The same rule as in the shader of the ground.
uniform vec2 uTiles; // side of its smallest squares, and how far the tiles with those reach
float landIn(vec2 xz, float q) {
  float cell = LAND_SIZE / float(LAND_N);
  vec2 p = (xz + LAND_SIZE * 0.5 - cell * 0.5) / q, f = fract(p);
  ivec2 i = ivec2(floor(p) * q / cell + 0.5), n = ivec2(int(q / cell + 0.5), 0);
  float a = landTexel(i + n.xy), b = landTexel(i + n.yx);
  if (f.x + f.y < 1.0) { float c = landTexel(i); return c + f.x * (a - c) + f.y * (b - c); }
  float c = landTexel(i + n.xx);
  return c + (1.0 - f.x) * (b - c) + (1.0 - f.y) * (a - c);
}
float landDrawn(vec2 xz, float dist) {
  float size = max(floor(log2(dist / uTiles.y)) + 1.0, 0.0), q = uTiles.x * exp2(size);
  return mix(landIn(xz, q), landIn(xz, q * 2.0), smoothstep(0.7, 0.97, dist / uTiles.y * exp2(-size)));
}
vec2 landFlip(vec2 uv) { return 1.0 - 2.0 * mod(floor(uv), 2.0); }
vec2 landSlope(vec2 xz) { vec2 uv = landUv(xz); return texture(uSlope, uv).rg * landFlip(uv); }
float riverLevel(vec2 xz) { return texture(uLevel, landUv(xz)).r; }
`;

/** The air itself, after Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique", 2020. */
export const AIR = /* glsl */ `
#define RG 6360.0
#define RT 6460.0
uniform float uHaze;
const vec3 GROUND_ALBEDO = vec3(0.105, 0.10, 0.065);
// Ozone takes the red out of light that comes a long way through the upper air, and that is what makes dusk blue. Its
// first number is for all of the red a screen shows, which is more than for the one wavelength the others go by. So the
// sun starts with a little more red, to have the colour it should by the time it arrives.
#define SUN_COLOUR vec3(1.083, 1.0, 1.0)
void airAt(float h, out vec3 ray, out float mie, out vec3 ext) {
  float dm = exp(-h / 1.05) * uHaze;
  ray = vec3(5.802, 13.558, 33.1) * 1e-3 * exp(-h / 8.0);
  mie = 3.996e-3 * dm;
  ext = ray + mie + 0.5e-3 * dm + vec3(2.6, 1.881, 0.085) * 1e-3 * max(0.0, 1.0 - abs(h - 25.0) / 15.0);
}
float hitSphere(vec3 o, vec3 d, float r) {
  float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c;
  if (q < 0.0) return -1.0;
  q = sqrt(q);
  float t = -b - q;
  if (t > 0.0) return t;
  t = -b + q;
  return t > 0.0 ? t : -1.0;
}
float phaseRay(float c) { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
float phaseMie(float c) {
  const float g = 0.78;
  const float g2 = g * g;
  float hg = 3.0 / (8.0 * PI) * ((1.0 - g2) * (1.0 + c * c)) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5));
  return hg;
}
uniform sampler2D uTransmittance;
uniform sampler2D uScatter;
// Kilometres from the ground to the end of the air, looking along the horizon.
#define AIR_WIDE 1132.2544
// What is left of the sun or the moon at a height in kilometres. c is the sine of how high it stands. Most of the picture
// is about lights just above the horizon, where the air takes the most. The rim of the earth cuts the disc of the sun.
vec3 sunThrough(float h, float c) {
  h = max(h, 0.0);
  float r = RG + h, low = h * (2.0 * RG + h), rho = sqrt(low), near = RT - r;
  float d = sqrt(r * r * c * c + near * (RT + r)) - r * c;
  vec2 uv = vec2((d - near) / (rho + AIR_WIDE - near), rho / AIR_WIDE);
  return texture(uTransmittance, uv * vec2(255.0 / 256.0, 63.0 / 64.0) + vec2(0.5 / 256.0, 0.5 / 64.0)).rgb * smoothstep(-0.005, 0.005, c + rho / r);
}
// Light that has bounced about in the air many times. Finer near the horizon and near the ground.
vec3 manyScatter(float h, float c) { return texture(uScatter, vec2(0.5 + 0.5 * sign(c) * sqrt(abs(c)), sqrt(max(h, 0.0) / (RT - RG)))).rgb; }
uniform sampler2D uAirBy;
// The same two for the light there is now, by height alone: straight from whichever throws the shadows, and from all of
// the air around.
vec3 castAt(float h) { return texture(uAirBy, vec2(0.25, sqrt(h / (RT - RG)))).rgb; }
vec3 glowAt(float h) { return texture(uAirBy, vec2(0.75, sqrt(h / (RT - RG)))).rgb; }
`;

/**
 * What hangs in the valley in the morning, a metre at a time: a thin haze that makes far hills pale, and banks of mist
 * that lie in the lowest ground along the river.
 */
export const MIST = /* glsl */ `
uniform float uMist;
uniform float uDamp;
float mistAt(vec3 p) {
  float h = max(p.y - riverLevel(p.xz), 0.0);
  float a = textureLod(uNoise, p.xz / 3900.0 + uTime * 0.00012, 0.0).r;
  float b = textureLod(uNoise, p.xz / 1150.0 - uTime * 0.0004, 0.0).g;
  // It lies in the lowest ground, deeper in some places than in others.
  float top = 4.0 + 17.0 * b;
  float bank = smoothstep(0.42, 0.7, a * 0.6 + b * 0.4) * exp(-h * h / (top * top));
  return uMist * bank + uDamp * exp(-h / 190.0);
}
`;

/** Metres that a cloud is ahead of the rain that falls from it, by the time that is down. */
export const LEAN = 460;

/** Showers: where they are and how hard it rains. */
export const RAIN = /* glsl */ `
${RAIN_GLSL}
// How far ahead of its rain each cloud is.
uniform vec2 uRainLean[RAINS];
`;

/** Fog that fills the valley in the morning: where its top is. Needs NOISE and LAND before it. */
export const FOG = /* glsl */ `
${FOG_GLSL}
// It lets the sun through, but not its shadows.
float fogShadow(vec3 p) { return exp(-0.5 * FOG_TAKES * uFog.y * max(fogLevel(p.xz) - p.y - 3.0, 0.0) / max(uSun.y, 0.06)); }
`;

/** What rain has left on the land, and what it does where it lands. Needs NOISE and LAND before it. */
export const WET = /* glsl */ `
uniform sampler2D uWet;
uniform int uRained;
// How wet it is at a spot, and how hard it rains there now.
vec2 wetAt(vec2 xz) { return uRained == 0 ? vec2(0.0) : textureLod(uWet, xz / LAND_SIZE + 0.5, 0.0).rg; }
// Awnings close to the camera: the middle and the height of each, and then which way it looks and half of its size.
#define ROOFS ${ROOFS}
uniform int uRoofs;
uniform vec4 uRoof[ROOFS];
uniform vec4 uEaves[ROOFS];
// Which of them something is under, or -1, and where that is in its own axes.
int roofOver(vec3 p, out vec2 own) {
  for (int i = 0; i < ROOFS; i++) {
    if (i >= uRoofs) break;
    vec2 d = p.xz - uRoof[i].xz, way = uEaves[i].xy;
    own = vec2(dot(d, way), dot(d, vec2(-way.y, way.x)));
    if (p.y < uRoof[i].y && all(lessThan(abs(own), uEaves[i].zw))) return i;
  }
  return -1;
}
// Drops that burst on something flat just now: the slope of their rings, and in z a glint where one landed.
vec3 pelt(vec2 xz, float hard) {
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float cell = k == 0 ? 0.19 : 0.31;
    vec2 q = xz / cell + float(k) * 17.3, i = floor(q);
    float own = hash12(i), beat = uTime * (1.7 + own) + own * 9.0, n = floor(beat), age = beat - n;
    vec3 luck = hash32(i + n * 5.31);
    float on = step(luck.z, hard);
    vec2 d = (q - i - mix(vec2(0.28), vec2(0.72), luck.xy)) * cell;
    float r = length(d), run = (r - age * cell * 0.3) / 0.012;
    sum.xy += d / (r + 1e-4) * (on * sin(run) * exp(-0.12 * run * run) * (1.0 - age) * (1.0 - age));
    sum.z += on * smoothstep(0.02, 0.0, r) * smoothstep(0.16, 0.0, age);
  }
  return sum;
}
`;

/** The sky as seen from the valley, from pictures that are redrawn as the sun moves. Needs NOISE and AIR before it. */
export const SKY = /* glsl */ `
uniform sampler2D uSky;
// The way to the sun over the ground, also when it is down.
uniform vec2 uSkyWay;
vec2 skyUv(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)) / (0.5 * PI);
  float v = 0.5 + 0.5 * sign(el) * sqrt(abs(el));
  float u = acos(clamp(dot(normalize(d.xz + 1e-6), uSkyWay), -1.0, 1.0)) / PI;
  return vec2(sqrt(u), v);
}
vec3 skyAt(vec3 d) { return texture(uSky, skyUv(d)).rgb; }
// Hills and woods around the eye: how high they reach that way, as the sine of the angle, and how much of what one sees
// there is haze.
uniform sampler2D uSkyline;
vec2 skylineAt(vec2 way) { return textureLod(uSkyline, vec2(atan(way.y, way.x) / (2.0 * PI), 0.5), 0.0).rg; }
// The picture of the clouds says how much light they catch from the sun, from above and from below, each by itself. It
// takes a while to draw, and by the time it is up the light has another colour.
uniform sampler2D uClouds;
// What those three are like at this moment, one in each column.
uniform mat3 uCloudLight;
// How far the eye has gone since the picture was drawn, with the drift of the clouds taken off.
uniform vec4 uCloudsGone;
// What the sun sends as high up as the ice, and where the eye is under its threads.
uniform vec3 uIceCast;
uniform vec2 uIceAt;
// Clouds are drawn for the whole sky onto a disc with straight up in the middle. Most of the disc goes to the part you
// see from a cockpit: near the horizon it is as fine up and down as it is around.
const float CLOUD_BEND = 0.2314;
// Metres to the clouds that way, as if every one of them hung at the same height.
float cloudsAway(vec3 d) {
  float up = max(CLOUD_BASE + 200.0 - uEye.y, 100.0) * 2.0 * 6.36e6, b = 6.36e6 * max(d.y, 0.0);
  return up / (b + sqrt(b * b + up));
}
// It is only a picture, but it slides past overhead.
vec4 cloudDisc(sampler2D disc, vec3 d, float away, vec2 gone) {
  vec3 q = normalize(vec3(d.x * away + gone.x, d.y * away + uEye.y - 120.0, d.z * away + gone.y));
  float el = asin(clamp(q.y, 0.0, 1.0));
  vec2 p = normalize(q.xz + 1e-6) * (1.0 - el + CLOUD_BEND * el * el);
  return texture(disc, p * 0.5 + 0.5) * smoothstep(-0.005, 0.03, d.y);
}
vec4 cloudLit(vec4 c) { return vec4(uCloudLight * c.rgb, c.a); }
// Far clouds sink into the haze: this much of them is lost with every metre.
float cloudHaze() { return 0.028e-3 * (0.6 + 0.4 * uHaze); }
// The sky shines through hazy clouds as if they were thin. Sun, moon and stars must not. The tops of tall ones are twice
// as far away as their floor and more.
float pastClouds(float a, float away) { return 1.0 - min(a * exp(away * 2.3 * cloudHaze()), 1.0); }
// Ice far above, combed into long soft threads by the wind.
vec4 iceAt(vec3 d) {
  vec2 p = mat2(0.86, 0.5, -0.5, 0.86) * (d.xz / max(d.y, 0.05) * 9000.0 + uIceAt), bend = p / 31000.0;
  p += vec2(5480.0, 16320.0) + 5200.0 * vec2(sin(bend.y * 1.7 + 2.0 * sin(bend.x)), sin(bend.x * 1.3 + 1.0 + 1.5 * sin(bend.y * 0.8)));
  float where = smoothstep(0.4, 0.9, textureLod(uNoise, p / vec2(118000.0, 66000.0) + 0.21, 0.0).r);
  float thread = textureLod(uNoise, p / vec2(94000.0, 21000.0), 1.0).g * 0.55 + textureLod(uNoise, p / vec2(151000.0, 17000.0) + 0.4, 1.0).b * 0.45;
  float ice = where * smoothstep(0.3, 1.0, thread) * 0.42 * smoothstep(0.02, 0.3, d.y);
  return vec4(uIceCast * (0.07 + 0.4 * phaseMie(dot(d, uSun))) + uCloudLight[1] * 0.2, 1.0) * ice;
}
vec4 cloudsAt(vec3 d) {
  vec4 c = cloudLit(cloudDisc(uClouds, d, cloudsAway(d), uCloudsGone.xy));
  return c + iceAt(d) * (1.0 - c.a);
}
`;

/** A beam is as strong as this many square metres further away from it. */
export const BEAM_SOFT = 25;

/**
 * The few lamps that matter most for this picture. By day there are none, and none of this costs more than one question.
 * LAMPS is how many there can be at once.
 */
export const LAMPLIGHT = /* glsl */ `
#define BEAM_SOFT ${BEAM_SOFT.toFixed(1)}
uniform int uLamps;
uniform vec4 uLampAt[LAMPS];    // where it is, and one over the square of its reach
uniform vec4 uLampLight[LAMPS]; // its light a metre away, and how sharp the edge of its beam is
uniform vec4 uLampAim[LAMPS];   // the way its beam points, and the cosine of where that ends. 0, 0, 0, -1 shines all round
// The light of one lamp at a spot, and the way to it. Most spots are out of reach of most lamps, and this asks that first.
vec3 lampAt(int i, vec3 p, out vec3 l) {
  vec4 at = uLampAt[i];
  vec3 to = at.xyz - p;
  float d2 = dot(to, to), near = 1.0 - d2 * d2 * at.w * at.w;
  l = vec3(0.0, 1.0, 0.0);
  if (near <= 0.0) return vec3(0.0);
  vec4 light = uLampLight[i], aim = uLampAim[i];
  l = to * inversesqrt(max(d2, 1e-4));
  float edge = sat((-dot(l, aim.xyz) - aim.w) * light.w);
  return light.rgb * (near * near * edge * edge / (d2 + (aim.w > -1.0 ? BEAM_SOFT : 0.12)));
}
// All of them on something that is not shiny. What is soft, such as leaves and smoke, is lit on its far side too: 0 to 1.
vec3 lampsOn(vec3 p, vec3 n, float soft) {
  vec3 sum = vec3(0.0);
  if (uLamps > 0) for (int i = 0; i < LAMPS; i++) {
    if (i >= uLamps) break;
    vec3 l, light = lampAt(i, p, l);
    sum += light * sat(mix(dot(n, l), 1.0, soft * 0.5));
  }
  return sum;
}
`;

export const LIGHT = /* glsl */ `
uniform vec3 uAmbient[6];
uniform sampler2D uShade;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMatrix[3];
uniform vec4 uShadowInfo;

vec3 ambientAt(vec3 n) {
  vec3 q = n * n;
  // Picking one by a number that was worked out would cost a look into memory each.
  return q.x * (n.x < 0.0 ? uAmbient[1] : uAmbient[0]) + q.y * (n.y < 0.0 ? uAmbient[3] : uAmbient[2]) + q.z * (n.z < 0.0 ? uAmbient[5] : uAmbient[4]);
}

float tapShadow(vec3 c, int k, vec2 off) {
  vec2 uv = (c.xy + off) * vec2(0.5, 0.5) + vec2(float(k & 1), float(k >> 1)) * 0.5;
  return texture(uShadow, vec3(uv, c.z));
}
// Shadows of things near the camera. The first map holds the helicopter and what stands around it. The other two hold
// trees and buildings, so the first one is never enough by itself.
float nearShadow(vec3 p, vec3 n) {
  float light = 1.0;
  for (int k = 0; k < 3; k++) {
    float texel = uShadowInfo[k];
    vec3 q = p + n * texel * 1.6 + uSun * texel * 1.2;
    vec3 c = (uShadowMatrix[k] * vec4(q, 1.0)).xyz;
    vec2 e = abs(c.xy - 0.5);
    float m = max(e.x, e.y);
    if (m < 0.492 && c.z < 1.0) {
      float s = 1.0 / uShadowInfo.w;
      float v = tapShadow(c, k, vec2(-0.4, -1.1) * s) + tapShadow(c, k, vec2(1.1, -0.4) * s) + tapShadow(c, k, vec2(0.4, 1.1) * s) + tapShadow(c, k, vec2(-1.1, 0.4) * s) + tapShadow(c, k, vec2(0.0)) * 2.0;
      light *= mix(v / 6.0, 1.0, k == 2 ? smoothstep(0.40, 0.49, m) : 0.0);
      if (k > 0) return light;
    }
  }
  return light;
}
// The same in one look at a map, for what is lit at its corners. Start with map 1 to leave out the helicopter and what
// stands around it.
float shadeAt(vec3 p, int first) {
  float light = 1.0;
  for (int k = first; k < 3; k++) {
    vec3 c = (uShadowMatrix[k] * vec4(p + uSun * uShadowInfo[k] * 2.0, 1.0)).xyz;
    vec2 e = abs(c.xy - 0.5);
    float m = max(e.x, e.y);
    if (m < 0.492 && c.z < 1.0) {
      light *= mix(tapShadow(c, k, vec2(0.0)), 1.0, k == 2 ? smoothstep(0.40, 0.49, m) : 0.0);
      if (k > 0) return light;
    }
  }
  return light;
}
// Shadows of the mountains, from a map that says how high the shade reaches at each spot, and how far away the mountain
// is. By that much the shade has sunk or risen since the map was drawn.
uniform float uShadeFall;
float hillShadow(vec3 p) {
  vec2 top = textureLod(uShade, landUv(p.xz), 0.0).rg;
  return smoothstep(-3.0, 9.0, p.y - top.x - top.y * uShadeFall);
}
uniform sampler2D uCloudShade;
uniform vec3 uCloudShadeAt;
// Shadows of the same clouds you see, from a map of how much sun gets past them.
float cloudShadow(vec3 p) {
  vec2 q = p.xz + uSun.xz / max(uSun.y, 0.05) * (CLOUD_BASE - p.y);
  float light = textureLod(uCloudShade, (q - uCloudShadeAt.xy) * uCloudShadeAt.z + 0.5, 0.0).r;
  return mix(max(light, 0.2), 1.0, smoothstep(CLOUD_BASE, CLOUD_BASE + 900.0, p.y));
}
// Rain takes most of the sun on its slanted way down through it. Pushed upright, a shower is a circle, and the way to the
// sun is still a straight line.
float rainShadow(vec3 p) {
  float lost = 0.0;
  for (int i = 0; i < RAINS; i++) {
    if (i >= uRains) break;
    vec4 r = uRain[i];
    vec2 lean = uRainLean[i] / CLOUD_BASE, o = p.xz - lean * p.y - r.xy, v = uSun.xz - lean * uSun.y;
    float R = r.z * 0.85, a = max(dot(v, v), 1e-4), b = dot(o, v), c = dot(o, o) - R * R, q = b * b - a * c;
    if (q <= 0.0) continue;
    q = sqrt(q);
    lost += r.w * max(min((q - b) / a, (CLOUD_BASE - p.y) / max(uSun.y, 0.05)) - max(-(b + q) / a, 0.0), 0.0);
  }
  return exp(-0.8 * RAIN_TAKES * lost);
}
// What gets past hills and clouds, and what is left of that down here.
float highLight(vec3 p) { return hillShadow(p) * cloudShadow(p); }
float farLight(vec3 p) {
  float light = highLight(p);
  if (uVeils == 0) return light;
  if (uRains > 0) light *= rainShadow(p);
  return uFog.y > 0.0 ? light * fogShadow(p) : light;
}
`;

/** What light does on something solid. */
export const SURFACE = /* glsl */ `
uniform sampler2D uEnv;
struct Surface {
  vec3 albedo;
  float rough;
  float metal;
  vec3 n;
  float ao;
  float through;   // how much light passes through, for leaves and canvas
  float gloss;     // strength of the plain reflection, 1 for most things
};

vec3 roughSky(vec3 r, float rough) {
  float l = clamp(rough * 4.0 - 0.6, 0.0, 3.0);
  float i = floor(l);
  vec2 uv = clamp(octUv(r), 0.5 / 64.0, 1.0 - 0.5 / 64.0);
  vec3 a = texture(uEnv, vec2((uv.x + i) * 0.25, uv.y)).rgb;
  vec3 b = texture(uEnv, vec2((uv.x + min(i + 1.0, 3.0)) * 0.25, uv.y)).rgb;
  return mix(a, b, l - i);
}

// The dark patch under a helicopter: how much of the sky its body hides. The body is a capsule from A to B.
uniform vec4 uHullA;
uniform vec4 uHullB;
float underHull(vec3 p, vec3 n) {
  vec3 ab = uHullB.xyz - uHullA.xyz;
  vec3 d = uHullA.xyz + ab * sat(dot(p - uHullA.xyz, ab) / max(dot(ab, ab), 1e-3)) - p;
  float l = length(d), r = uHullA.w;
  return 1.0 - uHullB.w * sat(dot(n, d) / l * 0.9 + 0.1) * min(1.0, r * r / (l * l)) * smoothstep(r * 0.85, r * 1.25, l);
}

vec3 lit(Surface s, vec3 p, vec3 v, float sun) {
  s.ao *= underHull(p, s.n);
  vec3 l = uSun, h = normalize(l + v);
  float nl = dot(s.n, l), nv = max(dot(s.n, v), 1e-3), nh = sat(dot(s.n, h)), vh = sat(dot(v, h));
  float a = max(s.rough * s.rough, 0.002), a2 = a * a;
  vec3 f0 = mix(vec3(0.04 * s.gloss), s.albedo, s.metal);
  vec3 body = s.albedo * (1.0 - s.metal);

  // Straight from the sun.
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float D = min(a2 / (PI * dd * dd), 600.0);
  float nls = sat(nl);
  float V = 0.5 / max(nls * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nls * nls * (1.0 - a2) + a2), 1e-4);
  float fc = pow(1.0 - vh, 5.0);
  vec3 F = f0 + (1.0 - f0) * fc * s.gloss;
  vec3 c = (body * (1.0 - F) + min(D * V, 60.0) * F * PI) * nls;
  // Through leaves and canvas, brightest looking toward the sun.
  float back = sat(-nl * 0.7 + 0.3) * (0.45 + 1.4 * pow(sat(dot(-v, l)), 5.0));
  c += body * vec3(1.0, 0.95, 0.62) * s.through * back;
  c *= uSunLight * sun;

  // From the sky and the ground around.
  vec3 r = reflect(-v, s.n);
  vec4 q = s.rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a004 = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + q.zw;
  float occ = sat(pow(nv + s.ao, 16.0 * s.rough + 1.0) - 1.0 + s.ao);
  c += body * (ambientAt(s.n) + ambientAt(-s.n) * s.through * 0.5) * s.ao;
  c += (f0 * ab.x + ab.y * s.gloss) * roughSky(r, s.rough) * occ;

  if (uLamps > 0) for (int i = 0; i < LAMPS; i++) {
    if (i >= uLamps) break;
    vec3 way, light = lampAt(i, p, way);
    if (light.g + light.r <= 0.0) continue;
    float wl = dot(s.n, way);
    vec3 half_ = normalize(way + v);
    float hn = sat(dot(s.n, half_)), hv = dot(v, half_), dl = hn * hn * (a2 - 1.0) + 1.0;
    // The usual shine, with its smaller terms run together.
    float shine = min(a2 / (dl * dl * max(hv * hv, 0.1) * (4.0 * s.rough + 2.0)), 40.0);
    c += light * ((body * mix(0.6, 1.0, s.ao) + shine * f0) * sat(wl) + body * vec3(1.0, 0.95, 0.62) * s.through * sat(0.2 - wl));
  }
  return c;
}
`;

/** Haze and mist between the eye and a point, from a coarse volume filled once a frame. */
export const HAZE = /* glsl */ `
#define AIR_FAR 26000.0
#define AIR_SLICES 32.0
uniform sampler2D uAir;
uniform vec4 uAirSize;
uniform vec2 uScreen;
vec4 airSlice(vec2 uv, float k) {
  vec2 tile = vec2(mod(k, 8.0), floor(k / 8.0));
  return texture(uAir, (tile + clamp(uv, uAirSize.zw, 1.0 - uAirSize.zw)) * vec2(0.125, 0.25));
}
vec4 hazeBetween(vec2 uv, float dist) {
  float s = sqrt(sat(dist / AIR_FAR)) * AIR_SLICES - 1.0;
  float i = floor(s);
  vec4 a = i < 0.0 ? vec4(0.0, 0.0, 0.0, 1.0) : airSlice(uv, i);
  return mix(a, airSlice(uv, min(i + 1.0, AIR_SLICES - 1.0)), s - i);
}
// Rain and fog, see src/view/veil.ts. The second number is how much of the light they take with every metre, the first is
// that times how far away they begin, and the third how often they take it by a third in all. Between two pixels, one with a
// little fog close by and one with a wall of it far away, the beginning alone would be somewhere in the middle, and the
// wall would stand there. Last, how much rain around the eye takes with every metre: the thick of a shower may begin
// further off, but what stands close by is in the rain too. And the light that comes from them.
uniform sampler2D uVeil;
uniform sampler2D uVeilLight;
// How much is left of what is that far away.
float pastVeil(vec4 v, float dist) { return exp(-min(max(dist * v.y - v.x, dist * v.w), v.z)); }
// How far one sees into it.
float intoVeil(vec4 v) { return (v.x + 0.6) / max(v.y, 1e-5); }
// Where the view ends in rain or fog, there is only the haze in front of that. It counts as equally thick all the way,
// which saves looking twice.
vec4 hazeBefore(vec2 uv, float dist, vec4 v, float left) {
  vec4 all = hazeBetween(uv, dist);
  float part = pow(max(all.a, 1e-4), min(intoVeil(v) / max(dist, 1.0), 1.0));
  return mix(vec4(all.rgb * (1.0 - part) / max(1.0 - all.a, 1e-4), part), all, left);
}
// The air between the eye and something: its own light, and how much is left of what is behind it.
vec4 airBetween(vec2 uv, float dist) {
  if (uVeils == 0) return hazeBetween(uv, dist);
  vec4 v = textureLod(uVeil, uv, 0.0);
  float left = pastVeil(v, dist);
  vec4 a = hazeBefore(uv, dist, v, left);
  return vec4(a.rgb + a.a * (1.0 - left) * textureLod(uVeilLight, uv, 0.0).rgb, a.a * left);
}
`;

/** How close together gusts travel over the land, radians a metre. The stage counts them on. */
export const GUSTS = 0.053;

export const FRAME = /* glsl */ `
uniform float uTime;
// How many of rain and fog there are anywhere. On a clear day nobody has to ask any further.
uniform int uVeils;
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uSunLight;
// The way the wind blows around the eye, and how many metres a second. Gusts are waves: where the one at the eye is.
uniform vec3 uWind;
uniform float uGust;
// The rotor nearest the ground: where it is, and how hard it blows (0 to about 1).
uniform vec4 uWash;
// What the player must not lose sight of, and how many metres around it. 0 for nothing.
uniform vec4 uSubject;
#define GUSTS ${GUSTS}
/** Wind at the ground: a steady breeze with gusts travelling along it. Returns a push in metres for something 1 m tall. */
vec2 breezeAt(vec2 xz, float phase) {
  float g = sin(dot(xz - uEye.xz, uWind.xy) * GUSTS + uGust) * 0.5 + 0.5;
  float f = sin(uTime * 3.1 + phase * 6.28 + xz.x * 0.6) * 0.35 + sin(uTime * 5.3 + phase * 17.0) * 0.15;
  return uWind.xy * (0.012 + 0.031 * g * g) * uWind.z * (1.0 + f);
}
/** How much of something at p has to give way, because it stands between the eye and what the player looks at. */
float inTheWay(vec3 p) {
  vec3 to = uSubject.xyz - uEye;
  float along = dot(p - uEye, to) / dot(to, to), off = length(p - uEye - to * along);
  return smoothstep(1.0, 0.6, off / max(uSubject.w * (0.5 + 0.5 * along), 1e-3)) * smoothstep(1.0, 0.86, along) * step(0.0, along) * step(1e-3, uSubject.w);
}
/** The blast under a rotor: straight out along the ground, strongest a rotor's width away, with ripples. */
vec2 washAt(vec3 p) {
  vec2 d = p.xz - uWash.xy;
  float r = length(d) + 1e-3, h = max(uWash.z - p.y, 0.0);
  float k = uWash.w * smoothstep(0.0, 4.5, r) * exp(-r * r / 520.0) * exp(-h * h / 330.0);
  return d / r * k * (0.75 + 0.25 * sin(r * 1.5 - uTime * 17.0));
}
`;
