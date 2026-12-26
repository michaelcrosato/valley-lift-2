import { GROUND_GLSL } from './ground.ts';

/**
 * How the ground looks: the scans of its layers laid over each other, wet, trodden and lit. With DECK it is the road on a
 * bridge (src/view/deck.ts), which has no land under it to ask.
 */
export const GROUND_FRAGMENT = /* glsl */ `
${GROUND_GLSL}
in vec3 vP;
#ifdef DECK
in vec3 vN;
in vec3 vDeck; // metres from the middle of the road, how broken it is, and how much of the sky it sees
#endif

struct Scan { vec3 colour, mean; float height; vec2 tilt; };
// How soft its larger copy is: so many times halved, a scan is one point.
#define SOFT 5.0

/** One layer of ground close up. 'foot' is the size of a pixel on the ground, as a power of two of metres. */
Scan scan(int i, vec2 q, vec2 dx, vec2 dy, float foot, float far, float fine) {
  vec4 about = uGroundMean[i];
  float s = about.a * (i == GRAVEL ? fine : 1.0), lod = foot + log2(s * SCAN);
  Scan r;
  vec3 mean = about.rgb, c = mean, h = vec3(0.5);
  // Far off the scan is finer than a pixel, and all that is left of it is its average. Do not look it up.
  if (lod < 7.6) {
    float fade = smoothstep(7.6, 6.4, lod);
    c = mix(mean, textureGrad(uGroundColour, vec3(q * s, float(i)), dx * s, dy * s).rgb, fade);
    h = mix(h, textureGrad(uGroundShape, vec3(q * s, float(i)), dx * s, dy * s).rgb, fade);
  }
  // The same scan again, larger and turned, breaks up the repeat. It is soft, so it needs no costly filter, and nobody can
  // tell that the leaves and stones in it are as big as plates.
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  const float S2 = 0.173, S3 = 0.041;
  vec3 at2 = vec3(turn * q * s * S2 + 0.37, float(i));
  vec3 c2 = textureLod(uGroundColour, at2, max(lod + log2(S2), log2(SCAN) - SOFT)).rgb;
  r.mean = mean;
  r.colour = c * mix(vec3(1.0), c2 / max(mean, 0.004), i == ROCK ? 0.85 : 0.4 + 0.35 * far);
  r.height = h.b;
  r.tilt = h.rg * 2.0 - 1.0;
  if (i == ROCK || i == SCREE) {
    vec2 h2 = textureLod(uGroundShape, at2, lod + log2(S2)).rg * 2.0 - 1.0;
    vec3 h3 = textureLod(uGroundShape, vec3(q * s * S3 + 0.71, float(i)), lod + log2(S3)).rgb;
    r.tilt += (h2 * turn) * 0.8 + (h3.rg * 2.0 - 1.0) * 0.8 * far;
    r.colour *= mix(1.0, 0.62 + 0.75 * h3.b, far);
  }
  return r;
}

void main() {
  float dist = distance(vP, uEye), far = smoothstep(30.0, 220.0, dist);
  vec3 v = (uEye - vP) / dist;
  #ifdef DECK
  vec3 n = normalize(vN);
  vec2 slope = -n.xz / max(n.y, 0.3);
  #else
  vec2 slope = landSlope(vP.xz);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  #endif
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  // Between the long and the short side of the pixel's footprint, so slopes seen edge on keep some life.
  float foot = 0.25 * log2(max(dot(dx, dx) * dot(dy, dy), 1e-12)), metres = exp2(foot);
  #ifdef DECK
  Ground g = deckAt(vP, vDeck, metres);
  #else
  Ground g = groundAt(vP, slope, metres);
  #endif

  // Only the three strongest layers are worth looking up, the strongest first. How strong one is and which it is travel
  // in the same number, the one before the point and the other behind it.
  vec3 best = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float k = floor(g.w[i] * 4096.0) + float(i) / 16.0, a = min(best.x, k), b = min(best.y, a);
    best = vec3(max(best.x, k), max(best.y, a), max(best.z, b));
  }
  vec3 colour = vec3(0.0), mean = vec3(1.0), tilt = vec3(0.0);
  float rough = 0.93, high = 0.0, level = -1.0, soft = 0.0;
  for (int k = 0; k < 3; k++) {
    float strong = floor(best[k]) / 4096.0;
    if (strong < 0.05) break;
    int i = int(fract(best[k]) * 16.0 + 0.5);
    // Which way the scan lies: where it is, and what its right and its up are in the world.
    vec2 q = vP.xz, qx = dx.xz, qy = dy.xz;
    vec3 right = vec3(1.0, 0.0, 0.0), up = vec3(0.0, 0.0, -1.0);
    if (i == ROCK) {
      // Cliffs are seen from the side, so lay it on from the side.
      up = vec3(0.0, 1.0, 0.0);
      if (abs(n.x) > abs(n.z)) { q = vP.zy; qx = dx.zy; qy = dy.zy; right = vec3(0.0, 0.0, 1.0); }
      else { q = vP.xy; qx = dx.xy; qy = dy.xy; }
      q.y = -q.y; qx.y = -qx.y; qy.y = -qy.y;
    } else if (i == FIELD) {
      // Its rows run along the field.
      const mat2 lie = mat2(0.86, -0.510294, 0.510294, 0.86);
      q = g.rows; qx = lie * qx; qy = lie * qy;
      right = vec3(0.86, 0.0, 0.510294); up = vec3(0.510294, 0.0, -0.86);
      if (g.turned) { qx = qx.yx; qy = qy.yx; right = vec3(-0.510294, 0.0, 0.86); up = vec3(-0.86, 0.0, -0.510294); }
    }
    Scan s = scan(i, q, qx, qy, foot, far, g.fine);
    // Stones and earth meet at a hard edge up close. Kinds of grass run into each other, and so does all of it far off.
    float here = strong + s.height * 0.55 * smoothstep(0.0, 0.2, strong);
    float edge = mix(i == MEADOW || i == DRY || i == FIELD ? 0.5 : 0.14, 1.0, far);
    float over = k == 0 ? 1.0 : sat((here - level + edge) / (edge + soft)) * smoothstep(0.03, 0.09, strong);
    colour = mix(colour, s.colour, over);
    mean = mix(mean, s.mean, over);
    tilt = mix(tilt, right * s.tilt.x + up * s.tilt.y, over);
    rough = mix(rough, i == ROCK ? 0.74 : i == SNOW ? 0.62 : i == GRAVEL ? 0.8 : 0.93, over);
    soft = mix(soft, edge, over);
    level = max(level, here);
    if (k == 0) high = s.height;
  }
  // What grows here has its own colour, and keeps the light and dark of the scan below it.
  colour = mix(colour, g.paint.rgb * (colour / max(mean, 0.004)), g.paint.a) * g.shade * (1.0 + dot(g.stripe, normalize(vP.xz - uEye.xz + 1e-3)));
  colour *= mix(groundPatch(vP.xz), 1.0, g.w[SNOW]);
  tilt *= 1.0 - 0.62 * g.sliced;
  tilt.xz += g.lean;
  float open_ = pasture(g);
  vec2 hummock = vec2(0.0);
  if (open_ > 0.03) {
    Sward sw = swardAt(vP.xz, dx.xz, dy.xz);
    colour *= mix(vec3(1.0), sw.colour * mix(0.72, 1.18, smoothstep(0.1, 0.7, sw.height)), open_ * mix(0.75, 1.0, far));
    hummock = sw.tilt * open_;
    tilt *= 1.0 - 0.4 * open_;
  }
  // Wild flowers colour the meadow from further off than their stalks are drawn, most where one looks along the ground.
  float bloom = smoothstep(STALKS * 0.5, STALKS, dist + 0.01);
  if (bloom > 0.0) bloom *= flowersAt(vP.xz, metres) * (g.w[MEADOW] + g.w[DRY] * 0.7) * smoothstep(0.5, 0.1, g.kept);
  colour = mix(colour, mix(uFlowerLow, uFlowerHigh, 0.6), bloom * min(0.55, 0.09 + 0.06 / max(v.y, 0.05)));

  // Wet along the water's edge.
  float above = vP.y - riverLevel(vP.xz), wet = g.wet * 0.85;
  if (above < 1.2) {
    float lap = noiseOver(vP.xz / 7.0, metres / 7.0).g - 0.5;
    wet = max(wet, smoothstep(0.9, 0.05, above + 0.5 * lap) * smoothstep(0.02, 0.2, g.mask.b + step(above, 0.0)));
  }
  // Rain soaks into bare earth and runs off everything else, and stays where it is flat and low.
  vec2 rained = wetAt(vP.xz), own_;
  if (rained.x > 0.0 && dist < 90.0 && roofOver(vP, own_) >= 0) rained *= vec2(0.25, 0.0);
  float bare = sat(g.w[DIRT] + g.w[GRAVEL] + g.w[SCREE] * 0.6), flat_ = smoothstep(0.16, 0.04, length(slope));
  if (rained.x > 0.0) {
    float low = noiseOver(vP.xz / 9.0 + 0.61, metres / 9.0).b * 0.6 + 0.4 * noiseOver(vP.xz / 27.0, metres / 27.0).g;
    g.wet = max(g.wet, rained.x * bare * flat_ * (0.35 + 0.75 * smoothstep(0.42, 0.62, low + 0.12 * g.pressed)));
    wet = max(wet, max(g.wet * 0.85, rained.x * mix(0.35, 0.85, max(bare, max(g.w[ROCK], g.w[FOREST])))));
  }
  // Wheels press the stones flat, and water stands where they went.
  tilt *= 1.0 - 0.55 * g.pressed;
  colour *= mix(1.0, 1.12, g.pressed * (1.0 - g.wet)) * mix(1.0, 0.5, wet);
  // Deep enough to cover the stones: a puddle.
  float pool = smoothstep(0.72, 0.95, g.wet - (high - 0.5) * 0.5) * (1.0 - far);
  tilt *= 1.0 - pool;
  colour *= 1.0 - 0.45 * pool;
  rough = mix(mix(rough, 0.32, wet), 0.06, pool);
  float burst_ = 0.0;
  if (rained.y > 0.0 && dist < 45.0) {
    // Every drop leaves a ring on a puddle and a glint on everything.
    vec3 hits = pelt(vP.xz, rained.y) * smoothstep(45.0, 22.0, dist);
    tilt.xz += hits.xy * pool * 0.5;
    burst_ = hits.z * (0.25 + 0.75 * max(bare, pool));
  }
  n = normalize(n + tilt * mix(1.0, mix(0.35, 1.25, g.w[ROCK]), smoothstep(60.0, 700.0, dist)) + vec3(hummock.x, 0.0, hummock.y) * 0.9);

  // Far off the trees thin out, and the ground takes on the colour of the wood.
  float ao = mix(0.35, 1.0, g.tint.r), wood = smoothstep(0.12, 0.6, g.mask.r), away = smoothstep(500.0, 1700.0, dist);
  if (wood * away > 0.01) {
    float mottled = noiseOver(vP.xz / 41.0, metres / 41.0).g * 0.6 + 0.4 * noiseOver(vP.xz / 210.0, metres / 210.0).r;
    colour = mix(colour, mix(vec3(0.021, 0.031, 0.013), vec3(0.13, 0.085, 0.018), smoothstep(0.55, 0.9, mottled)), wood * away * 0.9);
  }
  ao *= mix(1.0, 0.55, wood * (1.0 - away * 0.6));

  float sun = farLight(vP);
  if (dist < 1100.0) sun *= nearShadow(vP, n);
  sun *= mix(1.0, 0.42, wood * smoothstep(260.0, 600.0, dist) * (1.0 - away * 0.5));

  Surface f = Surface(colour, rough, 0.0, n, ao, 0.0, mix(0.6, 1.0, wet));
  vec3 c = lit(f, vP, v, sun);
  if (burst_ > 0.0) c = mix(c, vec3(0.75) * (ambientAt(vec3(0.0, 1.0, 0.0)) + uSunLight * sun * 0.5 + lampsOn(vP, n, 0.5)), 0.6 * burst_);
  o = finish(c, dist);
}
`;
