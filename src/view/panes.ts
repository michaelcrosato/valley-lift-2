/**
 * What one sees in a window. Behind every one of them is a room of its own, worked out for each pixel from where a look
 * through the glass ends up: on a wall, the floor, a table. Nothing of it is a model. `glazing` in assets/blender/parts.py
 * says what such a window has to bring along.
 */
export const PANES = /* glsl */ `
uniform float uGlow;
uniform float uAwake; // share of the windows with somebody up behind them
in vec3 vP;
in vec3 vN;
in vec2 vUv;        // across the opening and up, 0 to 1
in vec4 vTint;      // how wide and how high that is, as a share of two metres, and a number of its own
flat in vec4 vSurf; // what is in it, and how late somebody is up behind it
#ifdef COUNTED
flat in float vAge; // how many windows have got glass after this one
#endif
#define OLD 0
#define NEW 1
#define BARE 2
#define BURNT 0.995
const vec3 WOOD = vec3(0.27, 0.155, 0.075);
const float BAR = 0.64; // the frame across it is so far up

float seed_;
float own(float k) { return hash12(vec2(seed_ * 3.1, k * 17.3)); }
// A rectangle, with edges as soft as half a pixel.
float card(vec2 p, vec2 middle, vec2 half_, float px) {
  vec2 d = half_ - abs(p - middle);
  return smoothstep(-px, px, min(d.x, d.y));
}

// Curtains in the windows of those who never lost their glass, a hand behind it: none, tied back, straight, or across the
// lower half. x is how much of one there is, y its folds.
vec2 curtain(vec2 uv, vec2 px) {
  float kind = own(11.0), side = min(uv.x, 1.0 - uv.x), much = 0.2 + 0.09 * own(12.0);
  if (kind < 0.22) return vec2(0.0);
  if (kind < 0.8) {
    if (kind < 0.6) much = mix(0.17, 0.5, smoothstep(0.32, 1.05, uv.y)) + 0.05 * smoothstep(0.34, 0.0, uv.y);
    return vec2(smoothstep(much + px.x, much - px.x, side), 0.5 + 0.5 * sin(side * 74.0 + 2.0 * sin(side * 23.0 + seed_)));
  }
  float hem = 0.52 + 0.012 * sin(uv.x * 62.0);
  return vec2(smoothstep(hem + px.y, hem - px.y, uv.y), 0.5 + 0.5 * sin(uv.x * 58.0));
}

void main() {
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(vN), right = normalize(cross(n, vec3(0.0, 1.0, 0.0))), up = cross(right, n);
  int what = int(vSurf.x * 255.0 + 0.5);
  vec3 notes = pow(clamp(vTint.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
  vec2 size = notes.xy * 2.0;
  seed_ = floor(notes.z * 255.0 + 0.5);
  float home = vSurf.z;

  // Where the look goes in, and how far across and up it gets with every metre. All of it in metres from the lower corner of
  // the window, and into the room.
  vec2 q = vUv * size, r = -vec2(dot(v, right), dot(v, up)) / max(dot(n, v), 0.04);
  r = mix(r, vec2(1e-4), lessThan(abs(r), vec2(1e-4)));
  float px = 0.5 * max(fwidth(q.x), fwidth(q.y));
  vec3 from = vec3(q, 0.0), d = vec3(r, 1.0);
  vec3 low = vec3(-mix(0.6, 1.9, own(1.0)), -0.78, 0.0), high = vec3(size + vec2(mix(0.6, 1.9, own(2.0)), mix(0.2, 0.5, own(3.0))), mix(3.0, 4.4, own(4.0)));
  vec3 t = (mix(low, high, step(0.0, d)) - from) / d;
  float f = min(t.x, min(t.y, t.z));
  vec3 hit = from + d * f, face, paint;

  float wide = px * (1.0 + f / dist), fine = smoothstep(0.045, 0.012, wide);
  float seams = 1.0 - 0.4 * fine * smoothstep(0.43, 0.49, abs(fract((f == t.x ? hit.z : hit.x) * 6.5) - 0.5));
  if (f == t.y) {
    face = vec3(0.0, -sign(d.y), 0.0);
    float beam = smoothstep(0.34, 0.36, abs(fract(hit.z / 0.9) - 0.5));
    paint = d.y > 0.0 ? mix(vec3(0.60, 0.55, 0.46), WOOD, beam * fine) : WOOD * 0.85 * seams;
  } else {
    float k = own(5.0);
    vec3 wall = k < 0.35 ? vec3(0.60, 0.53, 0.40) : k < 0.6 ? vec3(0.44, 0.48, 0.37) : k < 0.85 ? vec3(0.58, 0.44, 0.26) : vec3(0.42, 0.45, 0.47);
    face = f == t.x ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, 0.0, -1.0);
    // Boards up to the chest, and above them whatever paint there was.
    paint = mix(wall, WOOD * 1.25 * seams, smoothstep(low.y + 0.97 + wide, low.y + 0.97 - wide, hit.y));
    if (f == t.z) {
      float side = step(0.5, own(6.0)), a = mix(low.x + 0.75, high.x - 0.75, side), b = mix(high.x - 0.95, low.x + 0.95, side);
      paint = mix(paint, WOOD * 0.5, card(hit.xy, vec2(a, low.y + 1.0), vec2(0.43, 1.0), wide));
      vec2 hangs = vec2(b, 0.93 + 0.12 * own(13.0)), big = vec2(0.19, 0.15) + vec2(0.12, 0.1) * own(14.0);
      paint = mix(paint, WOOD * 0.35, card(hit.xy, hangs, big + 0.035, wide));
      vec3 seen = hit.y > hangs.y + 0.03 * sin(hit.x * 19.0) ? vec3(0.48, 0.50, 0.46) : vec3(0.20, 0.24, 0.13);
      paint = mix(paint, seen, card(hit.xy, hangs, big, wide));
    }
  }

  // A table with a lamp on it, as high as the sill, and a chair on either side of that.
  vec3 flame = vec3(size.x * mix(0.15, 0.85, own(7.0)), 0.37, mix(1.3, 2.2, own(8.0)));
  float g = -from.y / d.y;
  vec2 on = vec2(from.x + d.x * g, g) - flame.xz;
  if (g > 0.0 && g < f && abs(on.x) < 0.72 && abs(on.y) < 0.42) {
    f = g;
    hit = from + d * f;
    face = vec3(0.0, 1.0, 0.0);
    vec2 check = step(0.5, fract(on * 4.2));
    paint = own(9.0) < 0.5 ? WOOD * 1.5 : mix(vec3(0.58, 0.55, 0.48), vec3(0.42, 0.10, 0.07), fine * 0.5 * (check.x + check.y));
  }
  for (float s = 1.0; s > -2.0; s -= 2.0) {
    float z = flame.z + s * 0.72;
    vec2 p = from.xy + r * z - vec2(flame.x + s * 0.3, 0.0);
    bool back_ = abs(p.x) < 0.2 && p.y < 0.2 && (p.y > 0.12 || abs(abs(p.x) - 0.17) < 0.03 || abs(p.x) < 0.03);
    if (z < f && back_) {
      f = z;
      hit = from + d * f;
      face = vec3(0.0, 0.0, -1.0);
      paint = WOOD * 0.8;
    }
  }
  if (home > BURNT) paint *= 0.12;

  // By day light falls in by the window, from the sky and, if it stands there, from the sun.
  float sun = farLight(vP) * nearShadow(vP, n), high_ = dot(uSun, n);
  vec3 sky = ambientAt(n), lit_ = uSunLight * sun, to = vec3(size * 0.5, 0.0) - hit;
  float d2 = dot(to, to);
  vec3 c = paint * sky * (0.08 + 0.5 * size.x * size.y * max(dot(face, to), 0.0) * hit.z / (d2 * d2 + 0.4));
  if (high_ > 0.02) {
    vec3 l = vec3(dot(uSun, right), dot(uSun, up), -high_);
    vec2 e = hit.xy + l.xy / high_ * hit.z;
    float falls = card(e, size * 0.5, size * 0.5 - 0.06, 0.012);
    falls *= smoothstep(0.02, 0.035, abs(e.x - size.x * 0.5)) * smoothstep(0.015, 0.03, abs(e.y - size.y * BAR));
    c += paint * lit_ * (falls * max(dot(face, l), 0.0) + 0.07 * high_);
  }
  // And in the evening there is the lamp on the table.
  float lamp = sat((uAwake - home) * 300.0) * uGlow * (0.9 + 1.1 * own(10.0));
  vec3 warm = mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.64, 0.33), own(15.0));
  if (lamp > 0.0) {
    vec3 l = flame - hit, a = flame - from;
    float l2 = dot(l, l), near = dot(a, d) / dot(d, d);
    c += paint * warm * lamp * (0.3 + 3.4 * max(dot(face, l), 0.0) / (sqrt(l2) * (l2 + 0.5)));
    if (near < f) {
      vec3 past = a - d * near;
      float p2 = dot(past, past);
      c += warm * lamp * (5.0 * smoothstep(0.05 + wide, 0.03, sqrt(p2)) + 0.012 / (p2 + 0.006));
    }
  }

  if (what == OLD) {
    vec2 hangs = curtain((q + r * 0.09) / size, px / size + 0.003);
    float k = own(16.0), folds = 0.55 + 0.45 * hangs.y;
    vec3 cloth = k < 0.7 ? vec3(0.50, 0.47, 0.40) : k < 0.85 ? vec3(0.40, 0.15, 0.11) : vec3(0.20, 0.27, 0.33);
    vec3 behind = warm * mix(vec3(1.0), cloth * 2.2, 0.6);
    c = mix(c, cloth * folds * (0.6 * sky + lit_ * max(high_, 0.0)) + behind * lamp * (0.7 + 0.3 * hangs.y), hangs.x);
  }

  #ifdef COUNTED
  if (what == NEW && vAge < 0.5) {
    // The last one that went in still has the white cross on it, so that nobody puts a hand through.
    float cross_ = 0.0;
    for (float s = -1.0; s < 2.0; s += 2.0) {
      vec2 p = q - size * vec2(0.5, 0.42), a = vec2(0.61 * s, 0.79);
      float along = dot(p, a), off = abs(p.x * a.y - p.y * a.x + 0.012 * sin(along * 6.0 + s)) + 0.006 * sin(along * 41.0 + s);
      cross_ = max(cross_, smoothstep(0.021 + px, 0.021 - px, off) * smoothstep(0.39 + px, 0.38 - px, abs(along)));
    }
    c = mix(c, 0.85 * (ambientAt(n) + lit_ * max(high_, 0.0)), 0.9 * cross_);
  }
  #endif

  if (what != BARE) {
    // Old putty never holds two panes quite the same way, and old glass has waves in it.
    vec2 which = vec2(step(0.5, vUv.x), step(BAR, vUv.y));
    vec2 lean = (hash22(which * 7.0 + seed_) - 0.5) * 0.026;
    if (what == OLD) lean += (texture(uNoise, q * 0.21 + seed_ * 0.137).rg - 0.5) * 0.05;
    vec3 m = normalize(n + right * lean.x + up * lean.y), way = reflect(-v, m);
    // It has two sides, and everything is in both of them.
    float F = 0.04 + 0.96 * pow(1.0 - sat(dot(m, v)), 5.0), R = 2.0 * F / (1.0 + F);
    vec4 cl = cloudsAt(way);
    // Across the street there is always something that stands higher than the land.
    float line = skylineAt(way.xz).x + 0.07;
    vec3 back_ = mix(roughSky(way, 0.15), skyAt(way) * (1.0 - cl.a) + cl.rgb, smoothstep(line - 0.02, line + 0.02, way.y));
    c = c * (1.0 - R) + back_ * R;
    vec3 h = normalize(v + uSun);
    float nh = sat(dot(m, h)), a2 = 0.0004, e = nh * nh * (a2 - 1.0) + 1.0;
    if (high_ > 0.0) c += min(lit_ * a2 / (e * e) * F * 0.25, vec3(26.0));
    if (uLamps > 0) for (int i = 0; i < LAMPS; i++) {
      if (i >= uLamps) break;
      vec3 l, light = lampAt(i, vP, l);
      if (light.r + light.g <= 0.0) continue;
      float hn = sat(dot(m, normalize(l + v))), b = hn * hn * (a2 - 1.0) + 1.0;
      c += min(light * a2 / (b * b) * F * 0.25, vec3(8.0)) * step(0.0, dot(n, l));
    }
  }
  o = finish(c, dist);
}
`;
