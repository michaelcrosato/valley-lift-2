import { DRIFTS_GLSL } from '#world/drifts.ts';
import { HAY, PLOTS_GLSL, PLOUGHED, ROOTS, SPROUTING, STUBBLE, UNCUT } from '#world/plots.ts';
import { DITCH, ROAD_HALF, RUT, WAY_STEPS, WHEELS } from '#world/ways.ts';
import { SHORT } from '#world/yard.ts';

/**
 * Layers of ground, chosen by the masks and by how steep and high it is. Each layer is a scan with height, so grass
 * thins out into gravel stone by stone instead of fading.
 */
const n = (v: number): string => v.toFixed(3);

/** The scans, in the order of the numbers below, and how many metres each covers before it repeats. */
export const GROUNDS = [
  ['meadow', 2.6],
  ['dry', 3],
  ['forest', 2.6],
  ['dirt', 3],
  ['gravel', 2.6],
  ['rock', 7],
  ['scree', 5],
  ['snow', 4],
  ['field', 4],
  ['sward', 48],
] as const;

export const GROUND_GLSL = /* glsl */ `
#define ROAD_HALF ${n(ROAD_HALF)}
#define DITCH ${n(DITCH)}
#define WHEELS ${n(WHEELS)}
#define RUT ${n(RUT)}
#define WAY_STEPS ${n(WAY_STEPS)}
#define SHORT ${n(SHORT)}
${Object.entries({ HAY, STUBBLE, PLOUGHED, SPROUTING, UNCUT, ROOTS })
  .map(([name, use]) => `#define USE_${name} ${use}`)
  .join('\n')}
${PLOTS_GLSL}
/** Noise where the card cannot work out the size of a pixel by itself. 'foot' is that size in the picture's own measure. */
vec4 noiseOver(vec2 uv, float foot) { return textureLod(uNoise, uv, log2(max(foot * 256.0, 1.0))); }
${DRIFTS_GLSL}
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
#define SWARD 9
// The average colour of each, and 1 / the metres it covers.
uniform vec4 uGroundMean[10];

struct Ground {
  float w[9];      // how much of each layer lies here
  vec4 mask, tint;
  float wet;       // puddles and spills
  float kept;      // grass trodden or cut short, 0 to 1. Above 1.1 something lies on it
  float pressed;    // pressed flat by wheels
  vec4 paint;      // the colour of what grows here, and how much of the ground it hides
  float shade;     // stripes left by scythes and machines
  vec2 stripe;     // and how much lighter they look to someone who looks along this
  float rough;     // how much of it is rough pasture, with tussocks and hummocks
  float tall;      // how high it stands, where 1 is what is usual for the layer
  vec2 lean;       // furrows: slope to east and to south
  float sliced;    // laid in slices by a plough: the lumps on them are flatter than on bare earth
  vec2 rows;       // where this is along and across its field, for scans that have rows
  bool turned;
  float fine;      // how much smaller the stones of the gravel are than by the river
};

// How wet ruts stay by themselves: mud. It takes rain to make puddles of them.
#define MUD 0.45
uniform sampler2D uWays, uYard;
uniform vec3 uYardAt;   // north-west corner of the ground painted in detail, and 1 / its side

/** Small wet things, such as the water in a rut: how much of them is left to see. Cut off at once, their edges go in steps. */
float seen(float foot) { return smoothstep(1.0, 0.35, foot); }

/** The valley road, 'r' metres from its middle. 'foot' is the size of a pixel on the ground in metres. */
float roadAt(float r, float foot, float wander, inout Ground g) {
  float edge = foot * 0.5 + 0.35, road = smoothstep(ROAD_HALF + edge, ROAD_HALF - edge, r + wander * 1.1);
  // Wheels keep two lines clean and push the loose stones to the middle and the sides.
  float lines = smoothstep(0.62 + foot, 0.2, abs(r - 1.12) + wander * 0.4);
  g.pressed = max(g.pressed, road * lines);
  return road;
}

/** How much of a road is the earth its stones lie in. */
float bedded(float road, float patches, Ground g) { return road * mix(0.33 + 0.12 * smoothstep(0.4, 0.65, patches), 0.6, g.pressed); }

/** Roads and tracks, drawn from the distance to their middle. */
void waysAt(vec2 xz, vec2 uv, float foot, float rough, inout Ground g, out float road, out float ruts) {
  vec4 way = texture(uWays, uv);
  road = ruts = 0.0;
  if (way.a < 0.02) return;
  float here = smoothstep(0.25, 0.75, way.a), wander = (rough - 0.5);
  vec3 off = (way.rgb * 255.0 - 127.5) / WAY_STEPS;

  float r = abs(off.r);
  road = here * roadAt(r, foot, wander, g);
  // A ditch on either side stays wet, and the grass there is kept off the road.
  g.wet = max(g.wet, here * smoothstep(1.0, 0.2, abs(r - DITCH) + wander * 0.8) * 0.4 * seen(foot));
  g.kept = max(g.kept, here * smoothstep(ROAD_HALF + 2.6, ROAD_HALF + 0.6, r + wander * 1.6) * 0.8);

  for (int k = 0; k < 2; k++) {
    float t = abs(k == 0 ? off.g : off.b);
    float rut = smoothstep(RUT * 1.9 + foot * 0.5, RUT * 0.6, abs(t - WHEELS) + wander * 0.26) * min(1.0, 1.0 / (0.6 + foot));
    ruts = max(ruts, here * max(rut, 0.35 * smoothstep(1.7, 1.0, t + wander)));
    g.pressed = max(g.pressed, here * rut);
    if (foot < 1.0) g.wet = max(g.wet, MUD * seen(foot) * here * rut * smoothstep(0.62, 0.8, noiseOver(xz / 31.0 + 0.2, foot / 31.0).g));
    g.kept = max(g.kept, here * smoothstep(2.6, 1.3, t + wander) * mix(0.5, 1.0, rut));
  }
  ruts *= 1.0 - road;
}

/**
 * Rough pasture as you see it from the air. It comes from two pieces of the same scan, each shifted by chance and
 * changing over every fifty metres or so, because the eye finds a repeat across a valley at once.
 */
struct Sward { vec3 colour; vec2 tilt; float height; };
Sward swardAt(vec2 xz, vec2 dx, vec2 dy) {
  float k = noiseOver(xz / 430.0 + 0.31, 0.0).g * 9.0, i = floor(k), f = smoothstep(0.3, 0.7, k - i);
  vec4 about = uGroundMean[SWARD];
  vec2 q = xz * about.a;
  dx *= about.a; dy *= about.a;
  vec3 c = vec3(0.0), h = vec3(0.0);
  if (f < 1.0) {
    vec3 at = vec3(q + hash22(vec2(i, 3.0)), float(SWARD));
    c += (1.0 - f) * textureGrad(uGroundColour, at, dx, dy).rgb;
    h += (1.0 - f) * textureGrad(uGroundShape, at, dx, dy).rgb;
  }
  if (f > 0.0) {
    vec3 at = vec3(q + hash22(vec2(i + 1.0, 3.0)), float(SWARD));
    c += f * textureGrad(uGroundColour, at, dx, dy).rgb;
    h += f * textureGrad(uGroundShape, at, dx, dy).rgb;
  }
  h.rg = h.rg * 2.0 - 1.0;
  return Sward(c / about.rgb, vec2(h.r, -h.g), h.b);
}

/** A wave with its crests 'wide' metres apart, from -1 to 1. It goes flat before it gets finer than a pixel. */
float crests(float x, float wide, float foot) { return cos(6.2832 * x / wide) * smoothstep(0.55, 0.2, foot / wide); }
/** A line at every 'wide' metres, 'half_' metres to either side. */
float lines(float x, float wide, float half_, float foot) {
  float d = abs(fract(x / wide + 0.5) - 0.5) * wide, e = foot * 0.6;
  return smoothstep(half_ + e, max(half_ * 0.5 - e, 0.0), d) * min(1.0, half_ * 2.0 / max(foot, 0.01));
}

/**
 * One field: what is sown, what machines and scythes left, and the strip of rank grass around it. Carts come from further
 * off than that: 'carted' says how much of their ruts there is.
 */
void fieldAt(vec2 xz, float farmed, float carted, float foot, float n1, float n2, float n4, inout Ground g, inout float left) {
  Plot f = plotAt(xz);
  g.rows = f.turned ? f.uv.yx : f.uv;
  g.turned = f.turned;
  float wander = (n4 - 0.5) * 1.6;
  float side = min(f.at.y, f.size.y - f.at.y), end = min(f.at.x, f.size.x - f.at.x);
  float luck = f.luck.x, luck2 = f.luck.y;
  // Carts go between the blocks, so what is sown there starts further in.
  float border = min(min(side, end), f.lane - 1.6);
  float inside = farmed * smoothstep(0.7 - foot * 0.5, 1.5 + foot * 0.5, border + wander * 0.6);
  if (f.lane < 4.0) {
    float t = f.lane, rut = smoothstep(RUT * 1.9 + foot * 0.5, RUT * 0.6, abs(t - WHEELS) + (n4 - 0.5) * 0.26) * min(1.0, 1.0 / (0.6 + foot));
    float worn = carted * left * max(rut, 0.3 * smoothstep(1.7, 1.0, t + wander * 0.6));
    g.w[DIRT] += worn;
    left -= worn;
    g.pressed = max(g.pressed, carted * rut);
    g.wet = max(g.wet, MUD * carted * rut * smoothstep(0.62, 0.8, n1) * seen(foot));
    g.kept = max(g.kept, carted * smoothstep(2.6, 1.3, t + wander * 0.6) * mix(0.5, 1.0, rut));
  }
  if (farmed <= 0.0) return;
  // Rows are nearly straight. Shifted by more than a tenth of their width, furrows would come apart into worms.
  float x = f.at.x, y = f.at.y + (n4 - 0.5) * 0.08 + (n1 - 0.5) * 0.7;
  // Around the ends the machine turns, and works along the border.
  float head = smoothstep(9.0, 8.4, end);
  if (head > 0.5) { float t = x; x = y; y = t; }
  vec2 across = f.turned ? vec2(${n(0.86)}, ${n(0.510294)}) : vec2(${n(-0.510294)}, ${n(0.86)});
  if (head > 0.5) across = vec2(-across.y, across.x);

  vec4 paint = vec4(0.0);
  float shade = 1.0, tall = 1.0, rough = 0.0, wave = 0.0, sliced = 0.0;
  int layer = -1;
  float cover = 1.0;
  if (f.use == USE_HAY) {
    // Cut some weeks ago. The scythe bends the grass one way and then the other.
    layer = MEADOW;
    float swath = clamp(crests(y, 7.6, foot) * 3.0, -1.0, 1.0);
    shade = 1.0 + swath * 0.05;
    g.stripe = vec2(across.y, -across.x) * (swath * 0.13 * left * inside);
    paint = vec4(mix(vec3(0.105, 0.135, 0.036), vec3(0.165, 0.16, 0.055), luck), 0.62);
    paint.rgb = mix(paint.rgb, vec3(0.27, 0.215, 0.105), 0.55 * lines(y + 1.9, 3.8, 0.34, foot) * smoothstep(0.35, 0.6, n2));
    tall = 0.34;
    rough = 0.38;
  } else if (f.use == USE_STUBBLE) {
    layer = FIELD;
    shade = 0.92 + 0.22 * luck;
    paint = vec4(0.39, 0.275, 0.115, 0.42 + 0.36 * lines(y, 4.6, 0.75, foot) * smoothstep(0.2, 0.5, n4 * 0.6 + n1 * 0.4));
    shade *= 1.0 - 0.2 * lines(abs(fract(y / 4.6) - 0.5) * 4.6 - 1.35, 20.0, 0.24, foot);
    tall = 0.8;
  } else if (f.use == USE_PLOUGHED) {
    layer = DIRT;
    paint = vec4(mix(vec3(0.062, 0.040, 0.024), vec3(0.105, 0.072, 0.045), luck * 0.7 + 0.3 * n2), 0.7);
    wave = 0.42;
    shade = 1.0 + 0.13 * crests(y, wave, foot) - 0.42 * lines(y, 11.0, 0.42, foot) + 0.1 * crests(y, 11.0, foot);
    g.lean += across * (0.5 * sin(6.2832 * y / wave) * smoothstep(0.5, 0.2, foot / wave));
    sliced = 1.0;
  } else if (f.use == USE_SPROUTING) {
    // Sown in autumn, a hand high, thin where the birds or the water got at it.
    layer = DIRT;
    float thin = smoothstep(0.2, 0.55, n1 * 0.5 + n2 * 0.5);
    paint = vec4(vec3(0.075, 0.125, 0.026), (0.5 + 0.3 * crests(y, 0.32, foot)) * mix(0.35, 1.0, thin));
    paint.a *= 1.0 - 0.8 * max(lines(y - 0.9, 18.0, 0.25, foot), lines(y + 0.9, 18.0, 0.25, foot));
    shade = 0.86;
  } else if (f.use == USE_UNCUT) {
    // Nobody came back to cut it. It goes grey, and the wind has laid it flat in places.
    layer = DRY;
    float laid = smoothstep(0.6, 0.64, n1 * 0.6 + n4 * 0.14 + 0.3 * luck2);
    paint = vec4(mix(vec3(0.33, 0.255, 0.125), vec3(0.26, 0.225, 0.14), luck), 0.8);
    shade = mix(0.94, 1.2, laid) * (1.0 - 0.45 * max(lines(y - 0.9, 21.0, 0.3, foot), lines(y + 0.9, 21.0, 0.3, foot)));
    shade *= 1.0 + 0.05 * crests(y, 0.62, foot);
    tall = mix(1.75, 0.5, laid);
  } else if (f.use == USE_ROOTS) {
    // Beet and cabbage. Part of the field has been dug.
    layer = DIRT;
    float dug = smoothstep(-0.5, 0.5, f.at.x - f.size.x * mix(0.3, 1.1, luck2) + wander);
    float row = 0.5 + 0.5 * crests(y, 0.8, foot);
    paint = vec4(mix(vec3(0.030, 0.058, 0.018), vec3(0.055, 0.07, 0.022), luck), smoothstep(0.25, 0.7, row) * 0.9 * (1.0 - dug));
    shade = 0.82;
    g.lean += across * (0.4 * sin(6.2832 * y / 0.8) * smoothstep(0.5, 0.2, foot / 0.8));
    sliced = 0.6;
  }
  if (layer < 0) return;
  float sown = left * inside;
  // Written out, because a graphics card is slow at finding a place in a list by a number it has worked out.
  if (layer == MEADOW) g.w[MEADOW] += sown;
  else if (layer == DRY) g.w[DRY] += sown;
  else if (layer == DIRT) g.w[DIRT] += sown;
  else g.w[FIELD] += sown;
  g.paint = mix(g.paint, paint, sown);
  g.shade = mix(g.shade, shade, sown);
  g.rough = mix(g.rough, rough, sown);
  g.sliced = mix(g.sliced, sliced, sown);
  g.tall = mix(g.tall, tall, sown);
  left -= sown;
  // What the plough cannot reach grows rank.
  float rank = farmed * (1.0 - inside / max(farmed, 0.01)) * left;
  g.w[DRY] += rank * 0.75;
  g.tall = mix(g.tall, 1.45, rank);
  left -= rank * 0.75;
}

/** Ground with nothing on it yet. */
Ground nothingAt(vec2 xz) {
  Ground g;
  for (int i = 0; i < 9; i++) g.w[i] = 0.0;
  g.mask = g.tint = g.paint = vec4(0.0);
  g.wet = g.kept = g.pressed = g.sliced = 0.0;
  g.shade = g.rough = g.tall = 1.0;
  g.lean = g.stripe = vec2(0.0);
  g.rows = xz;
  g.turned = false;
  g.fine = 1.0;
  return g;
}
// What people bring in a cart is finer than what the river leaves.
#define CARTED 2.4
// From the top layer down. Each takes its share of what the ones above have left.
#define LAY(i, a) { float c = sat(a) * left; g.w[i] += c; left -= c; }

/**
 * What lies on a bridge: the road, and grass where no wheel goes. 'deck' is how far from the middle of the road that is,
 * how broken it is there, and how open to the sky.
 */
Ground deckAt(vec3 p, vec3 deck, float foot) {
  Ground g = nothingAt(p.xz);
  g.tint.r = deck.z;
  g.kept = 0.7;
  g.rough = 0.4;
  float n2 = texture(uNoise, p.xz / 13.7 + 0.3).g, n4 = texture(uNoise, p.xz / 5.3 + 0.1).b, left = 1.0;
  float r = abs(deck.x), worn = smoothstep(0.25, 0.6, deck.y + (n4 - 0.5) * 0.5);
  float road = roadAt(r, foot, n4 - 0.5, g);
  g.fine = CARTED;
  LAY(DIRT, max(bedded(road, n2, g), worn * smoothstep(0.35, 0.6, n4 * 0.6 + n2 * 0.4)));
  LAY(GRAVEL, max(road, worn));
  LAY(DIRT, smoothstep(0.42, 0.6, n4) * 0.6);
  LAY(DRY, smoothstep(0.3, 0.7, n2 + 0.3 * n4));
  g.w[MEADOW] += left;
  // Moss in the shade of the walls.
  g.paint = vec4(mix(vec3(0.085, 0.095, 0.030), vec3(0.150, 0.130, 0.055), n4), 0.55 * smoothstep(0.75, 0.45, deck.z + (n2 - 0.5) * 0.4) * (1.0 - road));
  return g;
}

/** What lies at a spot. Pass 0 for 'foot' where there are no pixels. */
Ground groundAt(vec3 p, vec2 slope, float foot) {
  Ground g = nothingAt(p.xz);
  vec2 uv = landUv(p.xz);
  g.mask = texture(uMasks, uv);
  g.tint = texture(uTint, uv);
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

  if (max(road, laid) > 0.0) g.fine = CARTED;
  float left = 1.0;
  LAY(SNOW, smoothstep(690.0, 830.0, p.y + (n1 - 0.5) * 150.0 + (n2 - 0.5) * 60.0 - steep * 130.0 + slope.y * 60.0) * smoothstep(1.35, 0.85, steep));
  LAY(ROCK, smoothstep(0.7, 0.98, steep + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.16));
  LAY(DIRT, bedded(road, n2, g));
  LAY(GRAVEL, max(road, laid));
  LAY(DIRT, max(max(ruts, bare), smoothstep(0.3, 0.62, g.mask.g + (n2 - 0.5) * 0.5)));
  LAY(SCREE, smoothstep(0.35, 0.7, g.mask.a + (n2 - 0.5) * 0.5));
  LAY(GRAVEL, smoothstep(0.3, 0.6, g.mask.b + (n2 - 0.5) * 0.4));
  LAY(FOREST, smoothstep(0.22, 0.6, g.mask.r + (n2 - 0.5) * 0.35));
  // Nobody sows right up to the road, and whoever drives to a field leaves it somewhere else every time: their ruts grow
  // fainter beyond the last furrow until the grass has closed over them.
  float farmed = smoothstep(0.42, 0.58, g.tint.b + (n2 - 0.5) * 0.24), carted = smoothstep(0.04, 0.5, g.tint.b * (0.6 + 0.8 * n2));
  if (carted * left > 0.01) fieldAt(p.xz, farmed, carted, foot, n1, n2, n4, g, left);

  // What nobody sows. Every plant has its own ground, and where one ends the next begins.
  float wild = left, damp = g.tint.g, high = smoothstep(140.0, 460.0, p.y);
  float n5 = texture(uNoise, p.xz / 97.0 + 0.57).r;
  float dry = 0.42 + (n3 - 0.5) * 0.9 + (n1 - 0.5) * 0.45 + (n2 - 0.5) * 0.3 + (n4 - 0.5) * 0.16 - damp * 0.42 + high * 0.6 + (slope.y - slope.x) * 0.35;
  LAY(DRY, smoothstep(0.40, 0.60, dry));
  g.w[MEADOW] += left;
  // Bracken, gone rusty, along the woods and up the banks. Rushes where water stands.
  float woods = smoothstep(0.02, 0.16, g.tint.a);
  float fringe = woods * (1.0 + 0.7 * smoothstep(0.10, 0.34, steep)) - 0.6 * smoothstep(0.55, 0.85, damp);
  float fern = n3 * 0.3 + n5 * 0.42 + n2 * 0.18 + n4 * 0.1, want = 0.80 - 0.19 * min(fringe, 1.6);
  fern = smoothstep(want, want + 0.035, fern) * wild * woods;
  float rush = smoothstep(0.60, 0.635, damp * 0.55 + n1 * 0.32 + n4 * 0.13) * wild * (1.0 - fern);
  g.paint = mix(g.paint, vec4(mix(vec3(0.110, 0.070, 0.030), vec3(0.235, 0.155, 0.065), n4), 0.8), fern);
  g.paint = mix(g.paint, vec4(mix(vec3(0.050, 0.058, 0.022), vec3(0.120, 0.100, 0.042), n4), 0.8), rush);
  g.tall = mix(g.tall, 1.7, max(fern, rush));
  return g;
}

/** The colour of the ground from far away: what grass tints itself with. */
vec3 groundTone(Ground g) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 9; i++) c += g.w[i] * uGroundMean[i].rgb;
  return mix(c, g.paint.rgb, g.paint.a) * g.shade;
}
/** How much of it is grass that nobody mows, with tussocks and hummocks. */
float pasture(Ground g) {
  return sat((g.w[MEADOW] + g.w[DRY] + g.w[FOREST] * 0.35) * g.rough) * (1.0 - 0.75 * sat(g.kept));
}
float groundPatch(vec2 xz) {
  float a = texture(uNoise, xz / 27.0).g, b = texture(uNoise, xz / 173.0).r, c = texture(uNoise, xz / 1130.0 + 0.4).r;
  return 0.70 + 0.2 * a + 0.24 * b + 0.18 * c;
}
`;
