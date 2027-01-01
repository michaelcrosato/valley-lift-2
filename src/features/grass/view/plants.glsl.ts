import { GROUND_GLSL } from '#view/glsl/ground.ts';

/**
 * Grass and flowers. What the ground lets grow in a cell takes some two thousand steps to work out, and a tuft has sixty
 * corners. So it is worked out once for every cell around the eye and kept in a picture of whole numbers, which can hold
 * a height to the millimetre on any graphics card. The corners read it from there.
 */
const PACK = /* glsl */ `
#define TALLEST 2.0
#define STRIPE 0.13
uint pack4(vec4 v) { uvec4 q = uvec4(clamp(v, 0.0, 1.0) * 255.0 + 0.5); return q.x | q.y << 8 | q.z << 16 | q.w << 24; }
vec4 unpack4(uint p) { return vec4(uvec4(p, p >> 8, p >> 16, p >> 24) & 255u) / 255.0; }
// The first cell of the picture, east and south, and how many metres a cell is wide.
uniform vec3 uBed;
/** Everything grows a little beside the middle of its cell. The last number is one more piece of luck. */
vec3 luckOf(vec2 cell) { return hash32(cell + 0.5); }
`;

export const BED = /* glsl */ `
${GROUND_GLSL}
${PACK}
out uvec4 o;
uniform int uPresses;
uniform vec4 uPress[PRESSES];     // the middle of something that lies on the grass, and which way it points
uniform vec2 uPressHalf[PRESSES]; // half as wide and half as long as it is

/** How much of what grows here still stands up. The blades of a tuft spread over more than its own cell. */
float upright(vec2 xz) {
  float left = 1.0;
  for (int i = 0; i < uPresses; i++) {
    vec2 d = xz - uPress[i].xy, way = uPress[i].zw;
    vec2 q = abs(vec2(dot(d, way), dot(d, vec2(-way.y, way.x)))) - uPressHalf[i];
    left = min(left, smoothstep(0.1, 0.1 + 0.8 * uBed.z, max(q.x, q.y)));
  }
  return left;
}

/** Height of the ground, and how steeply it rises to the east and to the south right here. */
vec3 landLie(vec2 xz) {
  vec2 q = (xz + LAND_SIZE * 0.5) / LAND_SIZE * float(LAND_N) - 0.5;
  ivec2 i = ivec2(floor(q));
  vec2 f = q - vec2(i);
  float a = landTexel(i), b = landTexel(i + ivec2(1, 0)), c = landTexel(i + ivec2(0, 1)), d = landTexel(i + ivec2(1, 1));
  return vec3(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), vec2(mix(b - a, d - c, f.y), mix(c - a, d - b, f.x)) * float(LAND_N) / LAND_SIZE);
}

void main() {
  o = uvec4(0u);
  vec2 cell = uBed.xy + floor(gl_FragCoord.xy);
  vec2 xz = (cell + luckOf(cell).xy) * uBed.z, slope = landSlope(xz);
  vec3 lie = landLie(xz);
  Ground g = groundAt(vec3(xz.x, lie.x, xz.y), slope, 0.0);
  float w[9] = g.w;
  float tall = w[MEADOW] * 0.30 + w[DRY] * 0.46 + w[FIELD] * 0.17 + w[FOREST] * 0.12 + w[SCREE] * 0.06;
  float patchy = texture(uNoise, xz / 11.0).g, wide = texture(uNoise, xz / 47.0 + 0.2).r;
  // Up here it stands as high as the picture of the pasture says it does from the air.
  float open_ = pasture(g);
  Sward sw = swardAt(xz, vec2(0.3, 0.0), vec2(0.0, 0.3));
  tall *= g.tall * mix(0.45 + 1.1 * patchy * wide + 0.35 * wide, 0.42 + 1.5 * sw.height * sw.height + 0.4 * wide, open_);
  tall *= g.kept > 1.1 ? 0.0 : 1.0 - 0.72 * min(g.kept, 1.0);
  tall *= smoothstep(0.75, 0.35, length(slope)) * upright(xz);
  if (tall < 0.05 || lie.x - riverLevel(xz) < 0.3) return;
  vec3 tone = groundTone(g) * groundPatch(xz) * mix(vec3(1.0), sw.colour, open_ * 0.8);
  float dry = w[DRY] * 0.75 + w[FIELD] * 0.8 + 0.25 * patchy;
  float flowers = (w[MEADOW] + w[DRY] * 0.7) * smoothstep(0.5, 0.1, g.kept);
  o = uvec4(
    floatBitsToUint(lie.x),
    pack4(vec4(tall / TALLEST, dry, g.paint.a, g.tint.r)),
    pack4(vec4(sqrt(tone), flowers)),
    pack4(vec4(lie.yz, g.stripe / STRIPE) * 0.5 + 0.5)
  );
}
`;

/** What stands in a cell, for the corners of what grows there. */
const PLANT = /* glsl */ `
${PACK}
uniform highp usampler2D uPlants;
// Blades are thinner than a pixel. In the middle of one this could be far outside the blade, and darker than black.
centroid out vec3 vColour;

/** What reaches the eye from a corner. 'up' is how far up the plant it is. */
void show(vec3 p, vec3 n, vec3 colour, float ao, float through, float open_, float up) {
  float dist = distance(p, uEye);
  vec3 v = (uEye - p) / dist;
  float sun = farLight(p) * shadeAt(p, 0);
  float nl = sat(dot(n, uSun) * 0.75 + 0.25), wet = wetAt(p.xz).x;
  colour *= 1.0 - 0.24 * wet;
  float back = 0.35 + 1.5 * pow(sat(dot(-v, uSun)), 4.0);
  vec3 L = colour * (uSunLight * sun * (nl * mix(0.5, 1.0, ao) + back * through * 0.34 * ao) + ambientAt(n) * ao * mix(0.4, 1.0, open_));
  L += uSunLight * sun * (0.05 + 0.2 * wet) * pow(sat(dot(reflect(-uSun, n), v)), 8.0) * up;
  L += colour * lampsOn(p, n, 0.8) * mix(0.5, 1.0, ao);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 air = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, dist);
  vColour = min(L, vec3(40.0)) * air.a + air.rgb;
}
/** Plants grow out of the ground where their kind begins and sink back into it where it ends, so none pops up. */
float grown(float d, vec2 band) {
  return smoothstep(band.y, band.y * 0.78, d) * (band.x > 0.0 ? smoothstep(band.x * 0.8, band.x, d) : 1.0);
}
`;

/** Blades of grass, a block of cells at a time. */
export const GRASS_VERTEX = /* glsl */ `
${PLANT}
in vec4 aBlade;         // its cell within the block, which blade of the tuft, which corner of the blade
in vec2 aBlock;         // the first cell of the block
uniform vec2 uBand;     // metres from the eye where this kind begins and ends
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 0.0);
  vColour = vec3(0.0);
  vec2 cell = aBlock + aBlade.xy;
  uvec4 plant = texelFetch(uPlants, ivec2(cell - uBed.xy), 0);
  if (plant.y == 0u) return;
  vec3 r = luckOf(cell);
  vec2 xz = (cell + r.xy) * uBed.z;
  vec3 root = vec3(xz.x, uintBitsToFloat(plant.x), xz.y);
  float d = distance(root, uEye), band = grown(d, uBand);
  if (band < 0.02) return;

  vec4 look = unpack4(plant.y), tone = unpack4(plant.z), lie = unpack4(plant.w) * 2.0 - 1.0;
  float tall = look.x * TALLEST, blade = aBlade.z, row = floor(aBlade.w / 3.0), t = row / SEGMENTS, side = aBlade.w - row * 3.0 - 1.0;
  float a = blade * 2.39996 + r.z * 6.283, spread = sqrt(blade / BLADES);
  vec3 q = hash32(vec2(blade * 7.7, r.z * 51.0));
  float h = tall * (0.55 + 0.9 * q.x) * mix(1.0, 0.72, smoothstep(0.3, 1.0, spread));
  float width = mix(0.0075, 0.0125, q.y) * WIDE * (0.6 + tall);
  vec2 out2 = vec2(cos(a), sin(a));
  vec2 lean = out2 * (0.18 + 0.5 * q.z) * h;
  vec2 push = breezeAt(xz, r.z + q.x * 0.3) * h * 2.4 + washAt(root + vec3(0.0, 0.2, 0.0)) * h * 2.3;
  vec2 off = (lean + push) * t * t;
  float drop = 1.0 - 0.45 * min(dot(lean + push, lean + push) / max(h * h, 1e-4), 1.6) * t;
  vec2 foot = out2 * spread * uBed.z * 0.62;
  vec2 across = vec2(-sin(a + q.y), cos(a + q.y));
  // Blades seen edge on would vanish and flicker, so they never get thinner than about a pixel.
  width = side * max(width, d * 0.00085) * (1.0 - t * 0.6);
  vec3 p = root;
  p.xz += (foot + off + across * width) * band;
  p.y += (dot(lie.xy, foot) - 0.02 + h * t * max(drop, 0.12)) * band;

  vec3 straw = vec3(0.42, 0.33, 0.165), fresh = vec3(0.115, 0.15, 0.045);
  vec3 ground = tone.rgb * tone.rgb * (1.0 + STRIPE * dot(lie.zw, normalize(xz - uEye.xz + 1e-3)));
  vec3 colour = mix(ground, mix(fresh, straw, sat(look.y + (q.x - 0.5) * 0.5)), 0.5 * (1.0 - look.z)) * mix(0.62, 1.24, t) * (0.8 + 0.4 * hash12(cell + 7.3));
  show(p, normalize(vec3(out2.x * 0.55, 1.0, out2.y * 0.55)), colour, mix(0.35, 1.0, t), 0.75, look.w, t);
}
`;

/** Wild flowers: a stem, and petals in a spiral around its upper half. From some way off, only a few larger petals. */
export const FLOWER_VERTEX = /* glsl */ `
${PLANT}
in vec4 aBlade;         // which petal, how far along it, its side, how many there are. Petal 0 is the stem
in vec3 aFlower;        // its cell, and how good the ground has to be for it, 0 to 1
uniform vec2 uBand;
uniform vec4 uFlower;   // how tall, size of a petal
uniform vec3 uFlowerLow, uFlowerHigh;
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 0.0);
  vColour = vec3(0.0);
  vec2 cell = aFlower.xy;
  uvec4 plant = texelFetch(uPlants, ivec2(cell - uBed.xy), 0);
  vec4 tone = unpack4(plant.z);
  if (plant.y == 0u || aFlower.z >= tone.a) return;
  vec3 r = luckOf(cell), r2 = hash32(cell * 1.37 + 91.3);
  vec2 xz = (cell + r.xy) * uBed.z;
  vec3 root = vec3(xz.x, uintBitsToFloat(plant.x), xz.y);
  float band = grown(distance(root, uEye), uBand);
  if (band < 0.02) return;

  float blade = aBlade.x, t = aBlade.y, side = aBlade.z, k = blade / aBlade.w;
  float a = blade * 2.39996 + r.z * 6.283, h = uFlower.x * mix(0.73, 1.27, r2.y);
  vec3 q = hash32(vec2(blade * 7.7, r.z * 51.0));
  #ifdef FAR
    const bool stem = false;
  #else
    bool stem = blade < 1.0;
  #endif
  float up = stem ? t : 0.42 + 0.58 * k;
  vec2 push = breezeAt(xz, r.z) * 0.8 + washAt(root + vec3(0.0, 0.4, 0.0)) * 0.8;
  vec3 p = vec3(0.0, h * up, 0.0);
  p.xz += ((vec2(r2.z, r.x) - 0.5) * 0.3 + push) * up * up;
  vec3 dir = vec3(cos(a), 0.25, sin(a)), across = vec3(-sin(a), 0.3 * (q.x - 0.5), cos(a));
  float size = uFlower.y * SIZE * (1.35 - 0.8 * k);
  if (stem) p.xz += vec2(-sin(a), cos(a)) * side * 0.004 * (1.0 - t * 0.5);
  else p += dir * size * (0.3 + 1.6 * t) + across * side * size * 0.9;
  vec3 colour = stem ? vec3(0.06, 0.09, 0.03) : mix(uFlowerLow, uFlowerHigh, q.y * 0.6 + 0.4 * t);
  show(root + p * band, normalize(dir + vec3(0.0, 0.6, 0.0)), colour, 0.8, 0.7, unpack4(plant.y).w, t);
}
`;

export const PLANT_FRAGMENT = 'centroid in vec3 vColour; void main() { o = vec4(vColour, 1.0); }';
