import { Vector2, Vector3, Vector4, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FOG_SOFT, FOG_TAKES, HOLE, HOLES, RAINS, type Hole, type Rain } from '#world/weather.ts';
import { AIR, FOG, FRAME, HAZE, LAND, LEAN, LIGHT, NOISE, RAIN } from './glsl/common.ts';
import { Pass, picture, type Uniforms } from './pass.ts';

/** A shower as the picture needs it, with the way it travels. */
export interface Falling extends Rain {
  readonly vx: number;
  readonly vz: number;
}

/** Fog as the picture needs it, all in metres. */
export interface Lying {
  /** From the river to its top, 0 when there is none, and how thick it is, 0 to 1. */
  readonly deep: number;
  readonly thick: number;
  /** How far its waves have drifted. */
  readonly gone: { readonly x: number; readonly z: number };
  readonly holes: readonly Hole[];
  /** From the eye up to the top, less than 0 when the eye is above it. */
  readonly over: number;
  /** How much of what is below the eye is fog, 0 to 1. */
  readonly below: number;
}

const VEIL = /* glsl */ `
layout(location = 0) out vec4 oVeil;
layout(location = 1) out vec4 oLight;
uniform vec3 uRayX, uRayY, uRayZ;
uniform vec3 uFogGlow;
// The helicopter's body, from one end to the other.
uniform vec4 uHullA, uHullB;

float spreads(float g, float c) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }

// What one look has met so far: how often it lost a third of its light, the light it took up, and where what one sees
// of it is, as a sum of distances and of their squares. Those are counted from where it began, or they would be too big.
float tau = 0.0, begins = -1.0;
vec3 light = vec3(0.0), seen = vec3(0.0);
// How much what is around the eye takes with every metre, and for how many metres that is all one needs to know.
float around = 0.0, close = 0.0;
// So many metres of something that takes this much and shines like that.
void lay(float t, float ds, float takes, vec3 L) {
  if (takes < 1e-5) return;
  if (begins < 0.0) begins = t;
  float left = exp(-takes), w = exp(-tau) * (1.0 - left), m = 0.5 * ds, m2 = ds * ds / 3.0, at = t - begins;
  if (takes > 0.05) {
    float k = ds / takes, e = ds * left / (1.0 - left);
    m = k - e;
    m2 = 2.0 * k * k - e * (ds + 2.0 * k);
  }
  seen += w * vec3(1.0, at + m, at * at + 2.0 * at * m + m2);
  light += w * L;
  tau += takes;
}

// Whatever stands in it is hidden by the part in front. For that it counts as equally thick from one end to the other:
// where that begins, and how much it takes with every metre. Where nothing comes through any more only the near end
// matters, and otherwise its middle and its length. 'near' is where it would be if there was any.
vec2 fitted(float near) {
  if (seen.x < 1e-3) return vec2(near, 1e-4);
  // Never sharper than so many metres, or its far edge would be made of blocks.
  float mean = seen.y / seen.x, least = 2.0 + 0.05 * (begins + mean);
  float wide = sqrt(max(seen.z / seen.x - mean * mean, least * least)), solid = smoothstep(0.55, 0.97, seen.x);
  return vec2(max(begins + mean - wide * mix(1.732, 1.0, solid), 0.0), max(mix(tau / 3.464, 1.0, solid) / wide, 1e-6));
}

// Drops send sunlight back in a ring around the shadow of whoever looks, each colour at an angle of its own. A second
// ring further out has them the other way round.
vec3 rainbow(float c) {
  float a = degrees(acos(clamp(-c, -1.0, 1.0)));
  vec3 one = (a - vec3(42.4, 41.6, 40.7)) / 0.72, two = (a - vec3(50.3, 51.3, 52.8)) / 1.15;
  return exp(-one * one) + 0.3 * exp(-two * two) + 0.1 * smoothstep(42.0, 37.0, a);
}

// Rain does not fall evenly. It hangs down in strands, and those go along with the shower.
float strands(vec2 at, float up) {
  float a = textureLod(uNoise, at / 2700.0 + 0.13, 0.0).g, b = textureLod(uNoise, (at + up * vec2(0.13, -0.09)) / 7300.0 + 0.4, 0.0).r;
  return a * a * mix(0.5, 1.5, b);
}

// One shower along one look. 'near' is where the look comes closest to it.
void rainOn(int k, vec3 d, vec3 amb, vec3 sun, float phase, inout float near) {
  vec4 r = uRain[k];
  vec2 lean = uRainLean[k] / CLOUD_BASE;
  // Pushed upright, the slanted column is a circle on the ground, and a look is still a straight line.
  vec2 o = uEye.xz - lean * uEye.y - r.xy, v = d.xz - lean * d.y;
  float R = r.z * 1.5, a = max(dot(v, v), 1e-6), b = dot(o, v), c = dot(o, o) - R * R, q = b * b - a * c;
  if (k == 0) near = max(-b / a, 0.0);
  if (q <= 0.0) return;
  q = sqrt(q);
  float t0 = max((-b - q) / a, 0.0), t1 = (-b + q) / a;
  // It ends at the cloud, and at the ground far below the eye.
  if (d.y > 1e-4) t1 = min(t1, (CLOUD_BASE + 80.0 - uEye.y) / d.y);
  else if (d.y < -1e-4) t1 = min(t1, uEye.y / -d.y);
  if (t1 <= t0) return;
  // Most of what one sees of it is its near side, so the steps are short there and get longer.
  const int STEPS = 14;
  vec3 bow = 0.04 * rainbow(dot(d, uSun));
  float prev = t0, past = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float x = float(i + 1) / float(STEPS), end = mix(t0, t1, x * sqrt(x)), ds = end - prev, t = prev + 0.5 * ds;
    vec3 p = uEye + d * t;
    vec2 at = r.xy + o + v * t;
    float up = p.y / CLOUD_BASE, s = strands(at - r.xy, p.y), core = rainOf(r, at) / r.w;
    // Around the thick of it a few strands hang down by themselves, and some of them never reach the ground.
    float thin = smoothstep(1.45, 0.75, length(at - r.xy) / r.z) * smoothstep(0.32, 0.7, s) * smoothstep(-0.25, 0.7, up);
    // Under the cloud it hangs thicker, with shreds of cloud in it.
    float here = r.w * (core * mix(0.45, 1.9, s) + 0.45 * (1.0 - core) * thin) * mix(1.0, 2.6, smoothstep(0.3, 0.9, up)) * smoothstep(1.03, 0.86, up);
    // The cloud is wider than its rain. What light there is comes in below its rim: much near the ground, and hardly any
    // right under the cloud.
    float rim = 0.75 * max(1.0 - up, 0.0);
    float open = (0.24 + rim / sqrt(1.0 + rim * rim)) * mix(1.2, 0.86, core) * mix(1.3, 0.72, s);
    if (i % 3 == 0) past = highLight(p);
    if (i == 0 && t0 <= 0.0) around += here * RAIN_TAKES;
    if (here > 0.0) lay(prev, ds, here * RAIN_TAKES * ds, amb * open + sun * (past * rainShadow(p) * (phase + bow)));
    prev = end;
  }
}

// Waves go over the top of the fog. What is shorter than so many metres is left out.
float fogWaves(vec2 xz, float wide) {
  float fine = log2(max(wide / 1.68, 1.0));
  float a = textureLod(uNoise, (xz + uFog.zw) / 430.0, fine).r, b = textureLod(uNoise, (xz + uFog.zw * 1.7) / 1370.0 + 0.37, max(fine - 1.7, 0.0)).r;
  return ((a - 0.5) * 12.0 + (b - 0.5) * 11.0) * min(uFog.x / 34.0, 1.0);
}
// Metres that a few pixels are wide, that far away.
float pixels(float t) { return t * length(uRayY) * 11.8 / uScreen.y; }
float fogTop(vec2 xz, float t) { return fogLevel(xz) + fogWaves(xz, pixels(t)); }

// The sun on its top. Shadows of hills are soft there, and far away softer still, or their edges would flicker.
float fogSun(vec3 p, float t) {
  vec2 shade = textureLod(uShade, landUv(p.xz), 0.0).rg;
  float blur = 0.014 * t, light = smoothstep(-6.0 - blur, 12.0 + blur, p.y - shade.x - shade.y * uShadeFall) * cloudShadow(p);
  return uRains > 0 ? light * rainShadow(p) : light;
}

// Its top is white like snow, but soft: light goes some way in, and comes out again on the far side of every wave.
vec3 fogSkin(vec3 p, vec3 d, float t, vec3 amb) {
  float e = 7.0 + 0.012 * t, h = fogTop(p.xz, t);
  vec3 n = normalize(vec3(h - fogTop(p.xz + vec2(e, 0.0), t), e, h - fogTop(p.xz + vec2(0.0, e), t)));
  float c = dot(d, uSun), past = fogSun(p, t);
  // The shadow of the helicopter, and the small coloured rings around the shadow of whoever looks.
  vec3 to = mix(uHullA.xyz, uHullB.xyz, 0.5) - p;
  float off = length(cross(to, uSun)), a = degrees(acos(clamp(-c, -1.0, 1.0)));
  if (dot(to, uSun) > 0.0) past *= 1.0 - 0.6 * exp(-off * off / 26.0);
  vec3 one = (a - vec3(3.2, 2.8, 2.3)) / 0.62, two = (a - vec3(5.9, 5.2, 4.5)) / 0.8;
  vec3 rings = 0.34 * exp(-one * one) + 0.14 * exp(-two * two) + 0.2 * exp(-a * a / 3.0);
  // More of the sky is seen from the top of a wave than from between two, and one side of it is always brighter.
  vec3 sky = amb * (0.9 + 0.028 * (h - fogLevel(p.xz))) + (uAmbient[0] - uAmbient[1]) * n.x * 0.9 + (uAmbient[4] - uAmbient[5]) * n.z * 0.9;
  return uSunLight * (past * (0.74 * sat((dot(n, uSun) + 0.26) / 1.26) * (1.0 + rings) + 0.9 * spreads(0.6, c))) + max(sky, amb * 0.4);
}

// Fog along one look: first on to where the highest wave could be, then slowly through the waves, then a few metres at a
// time. How far it goes each time depends on how the fog lies as a whole and never on a single wave. Otherwise one row of
// pixels finds a wave far away that the next one steps over, and the fog has a shore made of dashes.
void fogOn(vec3 d, vec3 sides, inout float near) {
  float t = 0.0, prev = 0.0, was = 0.0, eye = 0.0, under = 0.0, last = 0.0, least = 1e9, above = 0.0;
  float crest = 9.0 * min(uFog.x / 34.0, 1.0);
  for (int i = 0; i < 56; i++) {
    vec3 p = uEye + d * t;
    // How far it goes at a time where the waves are.
    float far = 4.0 + 0.15 * t, go = clamp(1.4 / (abs(d.y) + 0.012), 1.5 + 0.02 * t, far);
    // How far this is above the fog as a whole, and above what a rotor has left of it.
    float whole = p.y - riverLevel(p.xz) - uFog.x * fogLie(p.xz);
    above = whole + fogOpen(p.xz);
    under = (above < crest ? fogWaves(p.xz, max(pixels(t), 0.5 * go)) : 0.0) - above;
    // Far away its edge is softer than a pixel is high.
    float now = sat(under / (FOG_SOFT + 0.008 * t));
    // It is not the same everywhere. Without that nobody in it could tell that they move.
    if (under > 0.0 && t < 260.0) now *= 0.62 + 0.76 * textureLod(uNoise, (p.xz + uFog.zw * 0.6) * 0.0071 + p.y * vec2(0.009, -0.007), 0.0).r;
    if (i == 0) {
      eye = under;
      around = now * FOG_TAKES * uFog.y;
      close = 14.0 * smoothstep(0.0, 0.3, now);
    }
    // It may have gone in somewhere on the way.
    float from = under > 0.0 && last < 0.0 ? mix(prev, t, last / (last - under)) : prev;
    lay(from, t - from, 0.5 * (was + now) * FOG_TAKES * uFog.y * (t - from), vec3(0.0));
    if (tau > 5.0 || t > 24000.0) break;
    if (-under < least) { least = -under; near = t; }
    if (d.y > 0.06 && whole > 20.0) break;
    prev = t;
    was = now;
    last = under;
    // As a whole it hardly slopes. Only the walls of a hole are steep, and they matter below its rim.
    float steep = 0.06, fall = max(-d.y, 0.0), hop = min(far, 2.0 * go);
    for (int k = 0; k < HOLES; k++) if (k < uHoled && distance(p.xz, uHoles[k].xy) < ${HOLE.ends + 30}.0) steep = 1.4;
    float deep = -above - crest - FOG_SOFT;
    if (whole > crest) t += max((whole - crest) / (fall + 0.06), hop);
    else if (above > crest) t += max((above - crest) / (fall + 1.4), hop);
    else if (deep < 0.0) t += go;
    else t += clamp(deep / (max(d.y, 0.0) + steep), 3.0 + 0.012 * t, 24.0 + 0.02 * t);
  }
  // One that skims over the top for a long time may not have got there yet. Going down, it would. But one that has been
  // through some fog close by has a hill behind that, and it is not known which comes first.
  float down = smoothstep(0.0, -0.008, d.y) * exp(-4.0 * tau);
  if (down > 0.01) {
    float there = max(prev, t + max(above, 0.0) / max(-d.y, 2e-3));
    if (there < 24000.0) lay(there, 90.0 + 0.02 * there, 4.0 * down, vec3(0.0));
  }
  float from = fitted(near).x;
  float inside = smoothstep(-2.0, 8.0, eye), c = dot(d, uSun);
  vec3 L = vec3(0.0);
  if (inside < 1.0) L = fogSkin(uEye + d * from, d, from, mix(sides, uAmbient[2], 0.6));
  if (inside > 0.0) {
    // In it, light comes from everywhere, a little more from above, and much more from where the sun is.
    vec3 q = uEye + vec3(0.0, max(eye, 0.0) + 3.0, 0.0);
    float slant = max(eye - 4.0, 0.0) * FOG_TAKES * uFog.y / max(uSun.y, 0.08);
    vec3 heart = uFogGlow * (0.94 + 0.2 * d.y) + uSunLight * (highLight(q) * 1.5 * spreads(0.72, c) * exp(-0.3 * slant));
    L = mix(L, heart, inside);
  }
  light += L * max(seen.x, 1e-3);
}

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  vec3 d = normalize(uRayZ + uRayX * q.x + uRayY * q.y);
  float c = dot(d, uSun), near = 30.0;
  vec3 sides = (uAmbient[0] + uAmbient[1] + uAmbient[4] + uAmbient[5]) * 0.25;
  if (uFog.y > 0.0) fogOn(d, sides, near);
  if (uRains > 0) {
    vec3 amb = mix(sides, uAmbient[2], 0.25) * vec3(0.68, 0.70, 0.73), sun = castAt(0.4) * PI;
    float phase = 0.55 * spreads(0.72, c) + 0.42 / (4.0 * PI), way = near;
    for (int i = 0; i < RAINS; i++) if (i < uRains) rainOn(i, d, amb, sun, phase, way);
    if (uFog.y <= 0.0) near = way;
    if (seen.x < 1e-3) light = amb * max(seen.x, 1e-3);
  }
  // Whoever stands in it sees near things through the same fog whichever way they look. What a look meets later on tells
  // it only what is far away, or every row of pixels would lay a shade of its own over a wall close by.
  vec2 v = fitted(near);
  oVeil = vec4(max(v.x * v.y, (v.y - around) * close), v.y, tau, around);
  oLight = vec4(light / max(seen.x, 1e-3), 1.0);
}
`;

/** One pixel of the veil for so many of the picture. Rain has no edges that would show it. */
const SHRINKS = 3;

/**
 * Rain and fog: what hangs between things and hides them, too thick and too sharply bounded for the haze. For every look
 * it says where they begin, how thick they are and what light comes from them, and `airBetween` in the shaders lays that
 * over whatever is behind.
 */
export class Veil {
  readonly #uniforms: Uniforms;
  #pass: Pass | undefined;
  #picture: WebGLRenderTarget | undefined;
  readonly #rain = Array.from({ length: RAINS }, () => new Vector4());
  readonly #lean = Array.from({ length: RAINS }, () => new Vector2());
  readonly #veil: { value: Texture | null } = { value: null };
  readonly #light: { value: Texture | null } = { value: null };
  readonly #fog = new Vector4();
  readonly #holes = Array.from({ length: HOLES }, () => new Vector3());
  /** How often fog takes the light by a third on its way straight down to the eye. */
  over = 0;
  /** How much of what is below the eye is white fog, 0 to 1. */
  below = 0;

  /** Make it before anything else that copies the shared uniforms. */
  constructor(uniforms: Uniforms) {
    this.#uniforms = uniforms;
    Object.assign(uniforms, {
      uVeils: { value: 0 },
      uVeil: this.#veil,
      uVeilLight: this.#light,
      uRains: { value: 0 },
      uRain: { value: this.#rain },
      uRainLean: { value: this.#lean },
      uFog: { value: this.#fog },
      uHoles: { value: this.#holes },
      uHoled: { value: 0 },
    } satisfies Uniforms);
  }

  /** Where it rains, hardest first. Tell it before every picture. */
  rains(list: readonly Falling[]): void {
    this.#uniforms.uRains!.value = Math.min(list.length, RAINS);
    list.slice(0, RAINS).forEach((r, i) => {
      this.#rain[i]!.set(r.x, r.z, r.wide, r.hard);
      const speed = Math.max(0.1, Math.hypot(r.vx, r.vz));
      this.#lean[i]!.set(r.vx / speed, r.vz / speed).multiplyScalar(LEAN);
    });
  }

  /** How the fog lies, if there is any. Tell it before every picture. */
  fog(f: Lying | undefined): void {
    this.#fog.set(f?.deep ?? 0, f?.thick ?? 0, f?.gone.x ?? 0, f?.gone.z ?? 0);
    this.#uniforms.uHoled!.value = Math.min(f?.holes.length ?? 0, HOLES);
    f?.holes.slice(0, HOLES).forEach((h, i) => this.#holes[i]!.set(h.x, h.z, h.off));
    // It gets thick within its first few metres, see FOG_SOFT.
    const into = Math.max(f?.over ?? 0, 0);
    const metres = into > FOG_SOFT ? into - FOG_SOFT / 2 : (into * into) / (2 * FOG_SOFT);
    this.over = metres * FOG_TAKES * (f?.thick ?? 0);
    this.below = f?.below ?? 0;
  }

  /** Whether there is anything at all. Everything that asks for sunlight wants to know, so it comes first. */
  ready(): void {
    const { uRains, uVeils } = this.#uniforms;
    uVeils!.value = (uRains!.value as number) + (this.#fog.y > 0 ? 1 : 0);
  }

  /** Works it out for the camera of this picture, which is `w` by `h` pixels. Costs nothing on a clear day. */
  draw(renderer: WebGLRenderer, w: number, h: number): void {
    const any = (this.#uniforms.uVeils!.value as number) > 0;
    // The first time it is drawn anyway, or the first shower of the day would begin with a hitch.
    if (!any && this.#pass) return;
    this.#pass ??= new Pass('rain and fog', FRAME + NOISE + LAND + AIR + RAIN + FOG + LIGHT + HAZE + VEIL, {
      ...this.#uniforms,
      // It must not read the picture it draws.
      uVeil: { value: null },
      uVeilLight: { value: null },
    });
    const [pw, ph] = [Math.ceil(w / SHRINKS), Math.ceil(h / SHRINKS)];
    if (this.#picture?.width !== pw || this.#picture.height !== ph) {
      this.#picture?.dispose();
      this.#picture = picture(pw, ph, { count: 2 });
      this.#veil.value = this.#picture.textures[0]!;
      this.#light.value = this.#picture.textures[1]!;
    }
    this.#pass.draw(renderer, this.#picture);
  }

  dispose(): void {
    this.#picture?.dispose();
    this.#pass?.dispose();
  }
}
