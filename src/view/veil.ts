import { Vector2, Vector4, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { AIR, FRAME, HAZE, LAND, LEAN, LIGHT, NOISE, RAIN, RAINS } from './glsl/common.ts';
import { Pass, picture, type Uniforms } from './pass.ts';

/** A shower as the picture needs it: metres and metres a second, and how hard it rains in the middle, 0 to 1. */
export interface Falling {
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
  readonly wide: number;
  readonly hard: number;
}

const VEIL = /* glsl */ `
layout(location = 0) out vec4 oVeil;
layout(location = 1) out vec4 oLight;
uniform vec3 uRayX, uRayY, uRayZ;

float spreads(float g, float c) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }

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

// One shower along one look. Adds to the light, and in 'lost' to how much it takes, times how far away, times that again.
// 'near' is where the look comes closest to it.
void rainOn(int k, vec3 d, vec3 amb, vec3 sun, float phase, inout vec3 lost, inout float near, inout vec3 light) {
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
    prev = end;
    vec3 p = uEye + d * t;
    vec2 at = r.xy + o + v * t;
    float up = p.y / CLOUD_BASE, s = strands(at - r.xy, p.y), core = rainOf(r, at) / r.w;
    // Around the thick of it a few strands hang down by themselves, and some of them never reach the ground.
    float thin = smoothstep(1.45, 0.75, length(at - r.xy) / r.z) * smoothstep(0.32, 0.7, s) * smoothstep(-0.25, 0.7, up);
    // Under the cloud it hangs thicker, with shreds of cloud in it.
    float here = r.w * (core * mix(0.45, 1.9, s) + 0.45 * (1.0 - core) * thin) * mix(1.0, 2.6, smoothstep(0.3, 0.9, up)) * smoothstep(1.03, 0.86, up);
    if (here <= 0.0) continue;
    // The cloud is wider than its rain. What light there is comes in below its rim: much near the ground, and hardly any
    // right under the cloud.
    float rim = 0.75 * max(1.0 - up, 0.0);
    float open = (0.24 + rim / sqrt(1.0 + rim * rim)) * mix(1.2, 0.86, core) * mix(1.3, 0.72, s);
    here *= RAIN_TAKES * ds;
    if (i % 3 == 0) past = hillShadow(p) * cloudShadow(p);
    vec3 L = amb * open + sun * (past * rainShadow(p) * (phase + bow));
    light += L * (exp(-lost.x) * (1.0 - exp(-here)));
    lost += here * vec3(1.0, t, t * t);
  }
}

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  vec3 d = normalize(uRayZ + uRayX * q.x + uRayY * q.y);
  float c = dot(d, uSun), near = 0.0;
  vec3 sides = (uAmbient[0] + uAmbient[1] + uAmbient[4] + uAmbient[5]) * 0.25;
  vec3 amb = mix(sides, uAmbient[2], 0.25) * vec3(0.68, 0.70, 0.73);
  vec3 sun = castAt(0.4) * PI, lost = vec3(0.0), light = vec3(0.0);
  float phase = 0.55 * spreads(0.72, c) + 0.42 / (4.0 * PI);
  for (int i = 0; i < RAINS; i++) if (i < uRains) rainOn(i, d, amb, sun, phase, lost, near, light);
  // Whatever stands in it is hidden by the part in front. For that it counts as equally thick from one end to the other,
  // and its middle and its length are those of the real one.
  float middle = lost.x > 1e-4 ? lost.y / lost.x : near;
  float half_ = lost.x > 1e-4 ? sqrt(3.0 * max(lost.z / lost.x - middle * middle, 100.0)) : 10.0;
  float first = max(middle - half_, 0.0), hides = 1.0 - exp(-lost.x);
  oVeil = vec4(first, lost.x / (middle + half_ - first), lost.x, 0.0);
  oLight = vec4(hides > 1e-3 ? light / hides : amb, 1.0);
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

  /** Works it out for the camera of this picture, which is `w` by `h` pixels. Costs nothing on a clear day. */
  draw(renderer: WebGLRenderer, w: number, h: number): void {
    const any = (this.#uniforms.uRains!.value as number) > 0;
    this.#uniforms.uVeils!.value = any ? 1 : 0;
    // The first time it is drawn anyway, or the first shower of the day would begin with a hitch.
    if (!any && this.#pass) return;
    this.#pass ??= new Pass('rain and fog', FRAME + NOISE + LAND + AIR + RAIN + LIGHT + HAZE + VEIL, {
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
