import { GROUND_GLSL } from '#view/glsl/ground.ts';

export const GROUND_VERTEX = /* glsl */ `
in vec3 aGrid;
in vec4 aNode;
out vec3 vP;
void main() {
  float q = aNode.z / float(QUADS);
  vec2 xz = aNode.xy + aGrid.xy * q;
  float near = landHeight(xz);
  // Close to where the next coarser size takes over, every second corner slides onto its neighbour.
  float d = distance(vec3(xz.x, near, xz.y), uEye), swap = aNode.z * REACH;
  float slide = smoothstep(swap * 0.7, swap * 0.97, d);
  vec2 odd = mod(aGrid.xy, 2.0);
  xz -= odd * q * slide;
  vP = vec3(xz.x, landHeight(xz) - aGrid.z * aNode.z * 0.02, xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

export const GROUND_FRAGMENT = /* glsl */ `
${GROUND_GLSL}
in vec3 vP;

struct Scan { vec3 colour, mean; float height; vec3 tilt; };

/** 'foot' is the size of a pixel on the ground, as a power of two of metres. */
Scan scan(int i, vec2 q, vec2 dx, vec2 dy, float foot, float far) {
  float s = 1.0 / TILE[i], lod = foot + log2(s * float(textureSize(uGroundColour, 0).x));
  Scan r;
  vec3 mean = groundMean(i), c = mean, h = vec3(0.5);
  // Far off the scan is finer than a pixel, and all that is left of it is its average. Do not look it up.
  if (lod < 7.6) {
    float fade = smoothstep(7.6, 6.4, lod);
    c = mix(mean, textureGrad(uGroundColour, vec3(q * s, float(i)), dx * s, dy * s).rgb, fade);
    h = mix(h, textureGrad(uGroundShape, vec3(q * s, float(i)), dx * s, dy * s).rgb, fade);
  }
  // The same scan again, larger and turned, breaks up the repeat. It is soft, so it needs no costly filter.
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  const float S2 = 0.173, S3 = 0.041;
  vec3 at2 = vec3(turn * q * s * S2 + 0.37, float(i));
  vec3 c2 = textureLod(uGroundColour, at2, lod + log2(S2)).rgb;
  float k = i == ROCK ? 0.85 : 0.4 + 0.35 * far;
  r.mean = mean;
  r.colour = c * mix(vec3(1.0), c2 / max(mean, 0.004), k);
  r.height = h.b;
  vec2 t = h.rg * 2.0 - 1.0;
  if (i == ROCK || i == SCREE) {
    vec2 h2 = textureLod(uGroundShape, at2, lod + log2(S2)).rg * 2.0 - 1.0;
    vec3 h3 = textureLod(uGroundShape, vec3(q * s * S3 + 0.71, float(i)), lod + log2(S3)).rgb;
    t += (h2 * turn) * 0.8 + (h3.rg * 2.0 - 1.0) * 0.8 * far;
    r.colour *= mix(1.0, 0.62 + 0.75 * h3.b, far);
  }
  r.tilt = vec3(t, 0.0);
  return r;
}

void main() {
  float dist = distance(vP, uEye), far = smoothstep(30.0, 220.0, dist);
  vec3 v = (uEye - vP) / dist;
  vec2 slope = landSlope(vP.xz);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  // Between the long and the short side of the pixel's footprint, so slopes seen edge on keep some life.
  float dx2 = dot(dx, dx), dy2 = dot(dy, dy), foot = 0.25 * (log2(max(dx2, dy2)) + log2(max(min(dx2, dy2), 1e-8)));
  Ground g = groundAt(vP, slope, exp2(foot));
  g.shade *= 1.0 + dot(g.stripe, normalize(vP.xz - uEye.xz + 1e-3));
  float w[9] = g.w;
  vec4 mask = g.mask, tint = g.tint;

  // Only the three strongest layers are worth looking up.
  int best[3] = int[3](0, 0, 0);
  float bw[3] = float[3](0.0, 0.0, 0.0);
  for (int i = 0; i < 9; i++) {
    if (w[i] > bw[0]) { bw[2] = bw[1]; best[2] = best[1]; bw[1] = bw[0]; best[1] = best[0]; bw[0] = w[i]; best[0] = i; }
    else if (w[i] > bw[1]) { bw[2] = bw[1]; best[2] = best[1]; bw[1] = w[i]; best[1] = i; }
    else if (w[i] > bw[2]) { bw[2] = w[i]; best[2] = i; }
  }
  Scan s[3];
  float level[3] = float[3](0.0, 0.0, 0.0), top = 0.0;
  for (int k = 0; k < 3; k++) {
    if (bw[k] < 0.05) { s[k] = Scan(vec3(0.0), vec3(0.0), 0.0, vec3(0.0)); continue; }
    int i = best[k];
    if (i == ROCK) {
      // Cliffs are seen from the side, so lay the scan on from the side.
      vec3 a = abs(n);
      bool alongX = a.x > a.z;
      vec2 side = alongX ? vP.zy : vP.xy, sx = alongX ? dx.zy : dx.xy, sy = alongX ? dy.zy : dy.xy;
      const vec2 flip = vec2(1.0, -1.0);
      Scan q = scan(i, side * flip, sx * flip, sy * flip, foot, far);
      q.tilt = alongX ? vec3(0.0, q.tilt.y, q.tilt.x) : vec3(q.tilt.xy, 0.0);
      s[k] = q;
    } else if (i == FIELD) {
      // Its rows run along the field.
      const mat2 lie = mat2(0.86, -0.510294, 0.510294, 0.86);
      vec2 qx = lie * dx.xz, qy = lie * dy.xz;
      s[k] = scan(i, g.rows, g.turned ? qx.yx : qx, g.turned ? qy.yx : qy, foot, far);
      vec2 t = vec2(s[k].tilt.x, -s[k].tilt.y);
      t = (g.turned ? t.yx : t) * lie;
      s[k].tilt = vec3(t.x, 0.0, t.y);
    } else {
      s[k] = scan(i, vP.xz, dx.xz, dy.xz, foot, far);
      s[k].tilt = vec3(s[k].tilt.x, 0.0, -s[k].tilt.y);
    }
    level[k] = bw[k] + s[k].height * 0.55 * smoothstep(0.0, 0.2, bw[k]);
    top = max(top, level[k]);
  }
  vec3 colour = vec3(0.0), mean = vec3(0.0), tilt = vec3(0.0);
  float total = 0.0, rough = 0.0;
  for (int k = 0; k < 3; k++) {
    int i = best[k];
    // Stones and earth meet at a hard edge up close. Kinds of grass run into each other, and so does all of it far off.
    bool grassy = i == MEADOW || i == DRY || i == FIELD;
    float b = max(level[k] - top + mix(grassy ? 0.5 : 0.14, 1.0, far), 0.0) * smoothstep(0.03, 0.09, bw[k]);
    colour += s[k].colour * b;
    mean += s[k].mean * b;
    tilt += s[k].tilt * b;
    rough += (i == ROCK ? 0.74 : i == SNOW ? 0.62 : i == GRAVEL ? 0.8 : 0.93) * b;
    total += b;
  }
  colour /= total; tilt /= total; rough /= total;
  // What grows here has its own colour, and keeps the light and dark of the scan below it.
  colour = mix(colour, g.paint.rgb * (colour * total / max(mean, 0.004)), g.paint.a) * g.shade;
  colour *= mix(groundPatch(vP.xz), 1.0, w[SNOW]);
  tilt.xz += g.lean;
  float open_ = pasture(g);
  vec2 hummock = vec2(0.0);
  if (open_ > 0.03) {
    Sward sw = swardAt(vP.xz, dx.xz, dy.xz);
    colour *= mix(vec3(1.0), sw.colour * mix(0.72, 1.18, smoothstep(0.1, 0.7, sw.height)), open_ * mix(0.75, 1.0, far));
    hummock = sw.tilt * open_;
    tilt *= 1.0 - 0.4 * open_;
  }

  // Wet along the water's edge.
  float above = vP.y - riverLevel(vP.xz);
  float wet = smoothstep(0.9, 0.05, above + 0.5 * (texture(uNoise, vP.xz / 7.0).g - 0.5)) * smoothstep(0.02, 0.2, mask.b + step(above, 0.0));
  // Wheels press the stones flat, and water stands where they went.
  tilt *= 1.0 - 0.55 * g.pressed;
  colour *= mix(1.0, 1.12, g.pressed * (1.0 - g.wet));
  wet = max(wet, g.wet * 0.85);
  colour *= mix(1.0, 0.5, wet);
  rough = mix(rough, 0.32, wet);
  // Deep enough to cover the stones: a puddle.
  float pool = smoothstep(0.72, 0.95, g.wet - (total > 0.0 ? s[0].height - 0.5 : 0.0) * 0.5) * (1.0 - far);
  tilt *= 1.0 - pool;
  colour *= 1.0 - 0.45 * pool;
  rough = mix(rough, 0.06, pool);

  n = normalize(n + tilt * mix(1.0, mix(0.35, 1.25, w[ROCK]), smoothstep(60.0, 700.0, dist)) + vec3(hummock.x, 0.0, hummock.y) * 0.9);
  float ao = mix(0.35, 1.0, tint.r);

  // Far off the trees thin out, and the ground takes on the colour of the wood.
  float wood = smoothstep(0.12, 0.6, mask.r), away = smoothstep(500.0, 1700.0, dist);
  float mottled = texture(uNoise, vP.xz / 41.0).g;
  vec3 crown = mix(vec3(0.021, 0.031, 0.013), vec3(0.13, 0.085, 0.018), smoothstep(0.55, 0.9, mottled * 0.6 + 0.4 * texture(uNoise, vP.xz / 210.0).r));
  colour = mix(colour, crown, wood * away * 0.9);
  ao *= mix(1.0, 0.55, wood * (1.0 - away * 0.6));

  float sun = farLight(vP);
  if (dist < 1100.0) sun *= nearShadow(vP, n);
  sun *= mix(1.0, 0.42, wood * smoothstep(260.0, 600.0, dist) * (1.0 - away * 0.5));

  Surface f = Surface(colour, rough, 0.0, n, ao, 0.0, mix(0.6, 1.0, wet));
  o = finish(lit(f, vP, v, sun), dist);
}
`;
