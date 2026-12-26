import {
  DataUtils,
  Mesh,
  RawShaderMaterial,
  Vector3,
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { Heavens } from '#world/heavens.ts';
import { AIR, FOG, FRAME, HAZE, HEAD, LAND, LIGHT, MIST, NOISE, RAIN, SKY } from './glsl/common.ts';
import { Clouds } from './clouds.ts';
import { Daylight } from './daylight.ts';
import { ORDER } from './order.ts';
import { Pass, picture as target, type Uniforms } from './pass.ts';
import type { Quality } from './quality.ts';
import { HAZE_FAR } from './skyline.ts';

/** What there is to see up there without the sun. `px` is how many radians a pixel covers. */
const NIGHT = /* glsl */ `
// The moon, twice as big as the real one, with its seas. By day it is a pale thing hardly brighter than the sky.
vec3 moonIn(vec3 d, float px) {
  const float R = 0.009;
  float c = dot(d, uMoonWay);
  vec3 L = uMoon * (0.10 * phaseMie(c) + 1.1 * exp((c - 1.0) * 2600.0));
  if (c < 0.9999) return L;
  vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonWay)), n = cross(uMoonWay, e);
  vec2 q = vec2(dot(d, e), dot(d, n)) / R;
  float r = length(q), sea = texture(uNoise, q * 0.052 + vec2(0.31, 0.74)).r * 0.65 + texture(uNoise, q * 0.13 + 0.2).g * 0.35;
  float face = mix(0.5, 1.0, smoothstep(0.40, 0.56, sea)) * (0.86 + 0.14 * sqrt(max(1.0 - r * r, 0.0)));
  return L + vec3(1.0, 0.96, 0.87) * face * min(0.1 * uDay.y, 2.4) * smoothstep(1.0, 1.0 - 1.5 * px / R, r);
}
// One star at most in each square of a grid laid over the whole sky. Far more faint ones than bright ones.
vec3 starsOf(vec3 d, float n, float seed, float px) {
  vec2 i = floor(octUv(d) * n);
  vec3 h = hash32(i + seed);
  float kind = hash12(i * 1.37 + seed), bright = pow(h.z, 9.0);
  float away = length(d - octDir((i + 0.2 + 0.6 * h.xy) / n)), wide = px * (0.7 + 0.8 * bright);
  float twinkle = 1.0 + 0.35 * sin(uTime * (4.0 + 7.0 * kind) + 40.0 * h.x) * smoothstep(0.8, 0.1, d.y);
  return mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.86, 0.68), kind * kind) * (0.035 + 1.5 * bright) * twinkle * smoothstep(wide, wide * 0.15, away);
}
vec3 starsIn(vec3 d, float px) {
  vec3 s = uStars * d;
  // Air near the horizon swallows the faint ones, and so does the light of the moon.
  return (starsOf(s, 60.0, 3.0, px) + starsOf(s, 150.0, 71.0, px) * 0.35) * smoothstep(0.02, 0.35, d.y) * (1.0 - 0.7 * smoothstep(0.75, 1.0, dot(d, uMoonWay)));
}
`;

const AMBIENT_SAMPLES = 128;
/** Six ways, and the light on top of the fog. */
const WAYS = 7;
/** Clouds light the sky that lights them. After so many times back and forth nothing changes any more. */
const BOUNCES = 3;
/** The light is worked out again as the sun moves, one part after the other, in rounds of so many pictures. */
const ROUND = 8;
/** Seconds in which light from the sky follows. It comes back from the graphics card in steps. */
const EASE = 0.25;
/** The same while hours go by like seconds. */
const QUICK = 0.06;
/** Radians the sun may jump before everything is drawn anew at once, and the least it has to move to matter. */
const JUMP = 0.012;
const LEAST = 1e-5;

/** How much fog there is straight above the eye: how often it takes the light by a third. And how much is below, 0 to 1. */
export interface Around {
  readonly over: number;
  readonly below: number;
}

/** Everything overhead: the colour of the air, clouds, the light they give, and the haze between things. */
export class Sky {
  readonly mesh: Mesh;
  readonly #uniforms: Uniforms;
  readonly #quality: Quality;
  readonly #lut = {
    through: target(256, 64),
    scatter: target(32, 32),
    sky: target(128, 256),
    by: target(2, 64),
  };
  readonly #ambient = target(WAYS, 1);
  readonly #env = target(256, 64);
  readonly clouds: Clouds;
  readonly #air: WebGLRenderTarget;
  readonly #passes: Record<'through' | 'scatter' | 'sky' | 'by' | 'ambient' | 'env' | 'air', Pass>;
  readonly light = new Daylight();
  /** Where the sun was when the sky was last drawn, and which haze the air was worked out for. */
  readonly #drawn = new Vector3();
  #haze = NaN;
  #turn = 0;
  /** What light from the sky is on its way to. Read back from the graphics card, which takes a few pictures. */
  readonly #coming = Array.from({ length: WAYS }, () => new Vector3());
  /** The same as it is by now, before any fog. */
  readonly #clear = Array.from({ length: WAYS }, () => new Vector3(0.2, 0.25, 0.3));
  readonly #lit = new Vector3();
  #fog: Around = { over: 0, below: 0 };
  /** Counts what was asked for, so that an old answer cannot replace a newer one. */
  #asked = 0;
  #waiting = false;

  constructor(quality: Quality, uniforms: Uniforms) {
    this.#uniforms = uniforms;
    this.#quality = quality;
    this.#air = target(quality.air[0] * 8, quality.air[1] * 4);

    const { light } = this;
    Object.assign(uniforms, {
      // Whichever throws the shadows: the sun, or the moon at night.
      uSun: { value: light.caster },
      uSunLight: { value: light.arrives },
      uCast: { value: light.cast },
      uMoon: { value: light.moonlight },
      uMoonWay: { value: light.moon },
      uStars: { value: light.stars },
      uSkyWay: { value: light.way },
      uDay: { value: light.day },
      uHaze: { value: 2.6 },
      uMist: { value: 0.0011 },
      uDamp: { value: 0.00005 },
      uAmbient: { value: Array.from({ length: 6 }, () => new Vector3(0.2, 0.25, 0.3)) },
      uOver: { value: 0 },
      uFogGlow: { value: new Vector3() },
      uTransmittance: { value: this.#lut.through.texture },
      uScatter: { value: this.#lut.scatter.texture },
      uAirBy: { value: this.#lut.by.texture },
      uSky: { value: this.#lut.sky.texture },
      uEnv: { value: this.#env.texture },
      uAir: { value: this.#air.texture },
      uAirSize: {
        value: [quality.air[0], quality.air[1], 0.5 / quality.air[0], 0.5 / quality.air[1]],
      },
      uRayX: { value: new Vector3() },
      uRayY: { value: new Vector3() },
      uRayZ: { value: new Vector3() },
    } satisfies Uniforms);
    this.clouds = new Clouds(quality, uniforms, light, this.#clear);

    const air = FRAME + AIR;
    this.#passes = {
      through: new Pass(
        'air: light left',
        `${air} out vec4 o;
        void main() {
          vec2 uv = (gl_FragCoord.xy - 0.5) / vec2(255.0, 63.0);
          float rho = uv.y * AIR_WIDE, r = sqrt(rho * rho + RG * RG), h = rho * rho / (r + RG), near = RT - r;
          float far = near + uv.x * (rho + AIR_WIDE - near);
          float c = clamp((AIR_WIDE * AIR_WIDE - rho * rho - far * far) / (2.0 * r * far), -1.0, 1.0), s = sqrt(1.0 - c * c);
          vec3 sum = vec3(0.0), ray, ext; float mie, was = 0.0;
          for (int i = 1; i <= 128; i++) {
            float x = float(i) / 128.0, end = far * x * x, t = 0.5 * (was + end);
            // How high that is, without taking one huge number from another.
            float up = h + (t * t + 2.0 * r * c * t) / (sqrt(r * r + t * t + 2.0 * r * c * t) + r);
            airAt(max(up, 0.0), ray, mie, ext);
            sum += ext * (end - was);
            was = end;
          }
          o = vec4(exp(-sum) * SUN_COLOUR, 1.0);
        }`,
        uniforms,
      ),
      scatter: new Pass(
        'air: light scattered many times',
        `${air} out vec4 o;
        void main() {
          float x = vUv.x * 2.0 - 1.0, c = x * abs(x), h = max(vUv.y * vUv.y * (RT - RG), 0.001);
          vec3 p = vec3(0.0, RG + h, 0.0), sun = vec3(sqrt(max(0.0, 1.0 - c * c)), c, 0.0);
          vec3 light = vec3(0.0), again = vec3(0.0), ray, ext; float mie;
          for (int i = 0; i < 64; i++) {
            float a = 2.0 * PI * fract(float(i) * 0.61803399), z = 1.0 - (float(i) + 0.5) / 32.0, r = sqrt(1.0 - z * z);
            vec3 d = vec3(r * cos(a), z, r * sin(a));
            float ground = hitSphere(p, d, RG), far = ground > 0.0 ? ground : hitSphere(p, d, RT), ds = far / 20.0;
            vec3 T = vec3(1.0);
            for (int k = 0; k < 20; k++) {
              vec3 q = p + d * ds * (float(k) + 0.5);
              float l = length(q), sc = dot(q / l, sun);
              airAt(l - RG, ray, mie, ext);
              vec3 s = ray + mie, st = exp(-ext * ds), part = (1.0 - st) / ext;
              again += T * s * part;
              light += T * s * part * sunThrough(l - RG, sc) / (4.0 * PI);
              T *= st;
            }
            if (ground > 0.0) {
              vec3 q = normalize(p + d * ground);
              light += T * sunThrough(0.0, dot(q, sun)) * max(dot(q, sun), 0.0) * GROUND_ALBEDO / PI;
            }
          }
          o = vec4(light / 64.0 / (1.0 - again / 64.0), 1.0);
        }`,
        uniforms,
      ),
      sky: new Pass(
        'air: sky',
        `${air} out vec4 o;
        uniform vec4 uDay;
        uniform vec3 uMoon;
        void main() {
          float u = vUv.x * vUv.x, v = vUv.y * 2.0 - 1.0, el = sign(v) * v * v * 0.5 * PI, az = u * PI;
          vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
          vec3 p = vec3(0.0, RG + 0.12, 0.0), sun = vec3(sqrt(1.0 - uDay.x * uDay.x), uDay.x, 0.0);
          float ground = hitSphere(p, d, RG), far = ground > 0.0 ? ground : hitSphere(p, d, RT);
          float c = dot(d, sun), pr = phaseRay(c), pm = phaseMie(c);
          bool night = uMoon.b > 0.0;
          vec3 L = vec3(0.0), T = vec3(1.0), ray, ext; float mie, prev = 0.0;
          for (int i = 0; i < 40; i++) {
            float x = (float(i) + 1.0) / 40.0, t = far * x * x, ds = t - prev;
            vec3 q = p + d * (prev + ds * 0.4);
            float l = length(q), sc = dot(q / l, sun);
            airAt(l - RG, ray, mie, ext);
            vec3 st = exp(-ext * ds);
            vec3 s = ((ray * pr + mie * pm) * sunThrough(l - RG, sc) + (ray + mie) * manyScatter(l - RG, sc)) * uDay.y;
            // The picture goes by the way to the sun, so the moon can only make the sky lighter all round.
            if (night) s += (ray + mie) * (sunThrough(l - RG, uDay.z) / (4.0 * PI) + manyScatter(l - RG, uDay.z)) * uMoon;
            L += T * s * (1.0 - st) / ext;
            T *= st;
            prev = t;
          }
          if (ground > 0.0) L += T * GROUND_ALBEDO / PI * castAt(0.0) * max(uSun.y, 0.0);
          o = vec4(L * PI, 1.0);
        }`,
        uniforms,
      ),
      by: new Pass(
        'air: light by height',
        `${air} out vec4 o;
        uniform vec4 uDay;
        uniform vec3 uMoon, uCast;
        void main() {
          float h = vUv.y * vUv.y * (RT - RG);
          o = vec4(vUv.x < 0.5 ? sunThrough(h, uSun.y) * uCast : manyScatter(h, uDay.x) * uDay.y + manyScatter(h, uDay.z) * uMoon, 1.0);
        }`,
        uniforms,
      ),
      ambient: new Pass(
        'light from the sky, six ways',
        `${FRAME + NOISE + LAND + AIR + SKY + RAIN + FOG + LIGHT} out vec4 o;
        void main() {
          int k = int(gl_FragCoord.x);
          if (k == 6) {
            // The seventh is what the sun lays on the top of the fog around the eye.
            float light = 0.0;
            if (uFog.y > 0.0) for (int i = 0; i < 8; i++) {
              float a = float(i) * 2.4;
              vec2 q = uEye.xz + vec2(cos(a), sin(a)) * (20.0 + 25.0 * float(i));
              light += highLight(vec3(q.x, fogLevel(q) + 4.0, q.y));
            }
            o = vec4(uSunLight * (max(uSun.y, 0.0) * light / 8.0), 1.0);
            return;
          }
          vec3 n = k == 0 ? vec3(1, 0, 0) : k == 1 ? vec3(-1, 0, 0) : k == 2 ? vec3(0, 1, 0) : k == 3 ? vec3(0, -1, 0) : k == 4 ? vec3(0, 0, 1) : vec3(0, 0, -1);
          vec3 t = abs(n.y) > 0.5 ? vec3(1, 0, 0) : vec3(0, 1, 0), b = cross(n, t), sum = vec3(0.0);
          vec3 bounce = GROUND_ALBEDO * (uSunLight * max(uSun.y, 0.0) * 0.7 + skyAt(vec3(0, 1, 0)) * 0.8);
          for (int i = 0; i < ${AMBIENT_SAMPLES}; i++) {
            float a = 2.0 * PI * fract(float(i) * 0.61803399), r2 = (float(i) + 0.5) / ${AMBIENT_SAMPLES}.0, r = sqrt(r2);
            vec3 d = normalize(t * r * cos(a) + b * r * sin(a) + n * sqrt(1.0 - r2));
            vec4 cl = cloudsAt(d);
            vec3 up = skyAt(d) * (1.0 - cl.a) + cl.rgb;
            // Hills stand all round, so light from near the horizon comes off them. This sky is darker than a real one is
            // next to its sun: shade would be half as light as you know it.
            sum += mix(bounce * 1.2, up * 1.8, smoothstep(0.02, 0.2, d.y));
          }
          sum /= ${AMBIENT_SAMPLES}.0;
          // The eye gets used to the blue of the shade. A camera does not, and grey stone would come out violet.
          o = vec4(mix(sum, vec3(dot(sum, vec3(0.2126, 0.7152, 0.0722))), 0.45), 1.0);
        }`,
        uniforms,
      ),
      env: new Pass(
        'blurred sky for reflections',
        `${FRAME + NOISE + LAND + AIR + RAIN + FOG + SKY} out vec4 o;
        uniform vec3 uAmbient[6];
        uniform float uOver;
        float rains;
        vec3 sides;
        vec3 around(vec3 d) {
          vec4 cl = cloudsAt(d);
          vec3 up = min(skyAt(d), vec3(6.0)) * (1.0 - cl.a) + cl.rgb;
          // Hills and woods in front of the sky. Towards the sun one sees their dark side.
          vec2 line = skylineAt(d.xz);
          vec3 facing = normalize(vec3(-d.x, 0.45, -d.z));
          vec3 hills = vec3(0.052, 0.055, 0.032) * (uSunLight * max(dot(facing, uSun), 0.0) + 0.45 * uAmbient[2] + 0.35 * sides);
          hills = mix(hills, min(skyAt(vec3(d.x, max(line.x, 0.04), d.z)), vec3(1.6)) * 0.6, line.y);
          float open = smoothstep(line.x - 0.035, line.x + 0.025, d.y);
          up = mix(hills, up, open);
          // Whoever stands in the rain sees rain in every puddle, not what is behind it.
          if (rains > 0.0) up = mix(up, 0.68 * sides, 1.0 - exp(-rains * RAIN_TAKES * mix(-${HAZE_FAR}.0 * log(1.001 - line.y), 700.0 / max(d.y, 0.1), open)));
          if (uOver > 0.0) up = mix(up, sides, 1.0 - exp(-uOver / max(d.y, 0.06)));
          vec3 land = GROUND_ALBEDO * (uSunLight * max(uSun.y, 0.0) + uAmbient[2]);
          return mix(mix(land, skyAt(vec3(d.x, 0.03, d.z)) * 0.5, 0.25 + 0.4 * smoothstep(-0.3, 0.0, d.y)), up, smoothstep(0.0, 0.04 + 0.08 * open, d.y));
        }
        // Fog stands like a wall around whoever has blown a hole into it.
        float wall(vec3 d) {
          float tau = 0.0, prev = 12.0;
          for (int i = 1; i < 5; i++) {
            float t = 12.0 * exp2(float(i)), ds = t - prev;
            vec3 p = uEye + d * (prev + 0.5 * ds);
            // Where it is still thick at the last stop, it goes on.
            tau += sat((fogLevel(p.xz) - p.y) / FOG_SOFT) * ds * (i == 4 ? 3.0 : 1.0);
            prev = t;
          }
          return 1.0 - exp(-tau * FOG_TAKES * uFog.y);
        }
        void main() {
          float k = floor(vUv.x * 4.0);
          vec3 r = octDir(vec2(fract(vUv.x * 4.0), vUv.y));
          float rough = (k + 0.6) / 4.0, a = rough * rough;
          rains = rainAt(uEye.xz);
          sides = 0.25 * (uAmbient[0] + uAmbient[1] + uAmbient[4] + uAmbient[5]);
          vec3 t = normalize(abs(r.y) < 0.9 ? cross(vec3(0, 1, 0), r) : cross(vec3(1, 0, 0), r)), b = cross(r, t), sum = vec3(0.0);
          float weight = 0.0;
          for (int i = 0; i < 64; i++) {
            float x = (float(i) + 0.5) / 64.0, ph = 2.0 * PI * fract(float(i) * 0.61803399);
            float c = sqrt((1.0 - x) / (1.0 + (a * a - 1.0) * x)), s = sqrt(1.0 - c * c);
            vec3 h = t * s * cos(ph) + b * s * sin(ph) + r * c, l = reflect(-r, h);
            float nl = dot(r, l);
            if (nl > 0.0) { sum += around(l) * nl; weight += nl; }
          }
          sum /= weight;
          // Its light is that of the side one sees, as the fog itself has it.
          if (uFog.y > 0.0) sum = mix(sum, 0.9 * (mix(sides, uAmbient[2], 0.6) - (uAmbient[0] - uAmbient[1]) * r.x * 0.8 - (uAmbient[4] - uAmbient[5]) * r.z * 0.8), wall(r));
          o = vec4(sum, 1.0);
        }`,
        uniforms,
      ),
      air: new Pass(
        'haze between things',
        `${FRAME + NOISE + LAND + AIR + MIST + RAIN + FOG + LIGHT + HAZE}
        out vec4 o;
        uniform vec3 uRayX, uRayY, uRayZ;
        float hazePhase(float g, float c) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
        void main() {
          vec2 t = vUv * vec2(8.0, 4.0), tile = floor(t), q = fract(t) * 2.0 - 1.0;
          int last = int(tile.x + tile.y * 8.0);
          vec3 d = normalize(uRayZ + uRayX * q.x + uRayY * q.y);
          float c = dot(d, uSun), pr = phaseRay(c), pm = phaseMie(c);
          // Droplets throw light mostly forward. What bounces about between them comes out every way, and is what makes
          // mist white from all sides.
          float pf = 0.62 * hazePhase(0.62, c) + 0.3 * hazePhase(0.25, c) + 0.42 / (4.0 * PI);
          // Mist lies in the open, so the sky lights it more than the hills do.
          vec3 amb = mix((uAmbient[0] + uAmbient[1] + uAmbient[4] + uAmbient[5]) * 0.25, uAmbient[2], 0.72) * 1.12;
          vec3 L = vec3(0.0), T = vec3(1.0), ray, ext; float mie, prev = 0.0;
          for (int i = 0; i <= last; i++) {
            float x = (float(i) + 1.0) / AIR_SLICES, end = x * x * AIR_FAR;
            int subs = i < 5 ? 1 : 2;
            float ds = (end - prev) / float(subs);
            for (int j = 0; j < subs; j++) {
              vec3 p = uEye + d * (prev + ds * (float(j) + 0.5));
              float h = max(p.y, 0.0) * 0.001;
              airAt(h, ray, mie, ext);
              float fog = p.y < 420.0 ? mistAt(p) : 0.0;
              float sun = p.y < 1500.0 ? farLight(p) : 1.0;
              vec3 e = ext * 1e-3 + fog, st = exp(-e * ds);
              vec3 s = ((ray * pr + mie * pm) * 1e-3 + fog * pf) * castAt(h) * PI * sun + (ray + mie) * 1e-3 * glowAt(h) * PI + fog * amb;
              L += T * s * (1.0 - st) / e;
              T *= st;
            }
            prev = end;
          }
          o = vec4(L, dot(T, vec3(0.3333)));
        }`,
        uniforms,
      ),
    };

    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    );
    this.mesh = new Mesh(
      geometry,
      new RawShaderMaterial({
        name: 'sky',
        glslVersion: GLSL3,
        uniforms,
        depthWrite: false,
        vertexShader: `${HEAD}in vec3 position; out vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
        fragmentShader: `${HEAD + FRAME + NOISE + LAND + MIST + AIR + SKY + HAZE}
        in vec2 vQ; out vec4 o;
        uniform vec3 uRayX, uRayY, uRayZ;
        uniform sampler2D uCloudsBefore;
        uniform float uCloudsNew;
        uniform vec3 uMoon, uMoonWay;
        uniform vec4 uDay;
        uniform mat3 uStars;
        ${NIGHT}
        void main() {
          vec3 d = normalize(uRayZ + uRayX * vQ.x + uRayY * vQ.y);
          float away = cloudsAway(d);
          vec4 cl = cloudDisc(uClouds, d, away, uCloudsGone.xy);
          if (uCloudsNew < 1.0) cl = mix(cloudDisc(uCloudsBefore, d, away, uCloudsGone.zw), cl, uCloudsNew);
          vec4 ice = iceAt(d);
          float past = pastClouds(cl.a, away) * (1.0 - ice.a);
          cl = cloudLit(cl);
          cl += ice * (1.0 - cl.a);
          vec3 L = skyAt(d) * (1.0 - cl.a) + cl.rgb;
          float px = 2.0 * length(uRayY) / uScreen.y;
          past *= smoothstep(-0.01, 0.01, d.y);
          if (uMoonWay.y > -0.02) L += moonIn(d, px) * past;
          // The first ones come out when the sky is nearly dark.
          if (uDay.w > 0.0) L += starsIn(d, px) * uDay.w * uDay.w * past;
          // Only thin cloud lets the disc of the sun itself be seen. At night uSun is the moon, which is a disc already.
          else L += uSunLight * smoothstep(0.99996, 0.999985, dot(d, uSun)) * 260.0 * past * smoothstep(0.05, 0.5, past);
          // The far end of the haze volume, for its mist only: the sky picture already has the clear air.
          vec2 uv = gl_FragCoord.xy / uScreen;
          float low = smoothstep(0.14, 0.0, d.y);
          if (low > 0.0) {
            vec4 a = hazeBetween(uv, AIR_FAR);
            L = mix(L, L * a.a + a.rgb, low * 0.85);
          }
          if (uVeils > 0) {
            vec4 v = textureLod(uVeil, uv, 0.0), a = hazeBetween(uv, v.x + 0.6 / v.y);
            L = mix(textureLod(uVeilLight, uv, 0.0).rgb * a.a + a.rgb, L, exp(-v.z));
          }
          o = vec4(L, 1.0);
        }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.sky;
  }

  /** Takes over where sun and moon stand. Costs next to nothing, so call it before every picture. */
  set(h: Heavens): void {
    this.light.set(h, this.#uniforms.uHaze!.value as number);
  }

  /** The light is not at all what it was in the last picture: a game was loaded, or a night went by. */
  get jumped(): boolean {
    return this.#drawn.angleTo(this.light.sun) > JUMP || this.#haze !== this.#uniforms.uHaze!.value;
  }

  /** Draws the sky and works out its light anew, all at once. */
  renew(renderer: WebGLRenderer): void {
    if (this.#haze !== this.#uniforms.uHaze!.value) {
      this.#haze = this.#uniforms.uHaze!.value as number;
      this.#passes.through.draw(renderer, this.#lut.through);
      this.#passes.scatter.draw(renderer, this.#lut.scatter);
    }
    this.#paint(renderer);
    this.#bounce(renderer);
  }

  /** Draws some more of the clouds. Returns how much of what is wanted now is done, 0 to 1. For tools that wait for it. */
  cloudStep(renderer: WebGLRenderer, rows: number): number {
    if (this.clouds.done < 1 && this.clouds.draw(renderer, rows)) {
      this.clouds.cut();
      this.#bounce(renderer);
    }
    return this.clouds.done;
  }

  /**
   * What has to be drawn up there between two frames, `dt` seconds apart. In a `hurry` every picture has a sky of its own:
   * the sun goes by so fast that rounds would show. `elsewhere`: the eye has jumped, and what is around it is new.
   */
  work(renderer: WebGLRenderer, dt: number, hurry: boolean, fog: Around, elsewhere = false): void {
    this.#fog = fog;
    this.#uniforms.uOver!.value = fog.over;
    const waiting = this.clouds.done < 1;
    this.clouds.work(renderer, hurry);
    // Clouds are part of the light, so the first picture of them changes it.
    if (waiting && this.clouds.done >= 1) this.#bounce(renderer);

    const turn = this.#turn++ % ROUND;
    if ((hurry || turn === 0) && this.#drawn.angleTo(this.light.sun) > LEAST) this.#paint(renderer);
    if (hurry || turn === 2) this.#ask(renderer);
    const soon = 1 - Math.exp(-dt / (hurry ? QUICK : EASE));
    this.#coming.forEach((v, i) => this.#clear[i]!.lerp(v, soon));
    this.#close();
    if (hurry || turn === 4 || elsewhere) this.#passes.env.draw(renderer, this.#env);
  }

  /**
   * Fog around the eye takes the place of the sky. It lets most of the light through, but that comes from everywhere: from
   * the sides nearly as much as from above.
   */
  #close(): void {
    const { over, below } = this.#fog;
    const now = this.#uniforms.uAmbient!.value as Vector3[];
    const glow = this.#uniforms.uFogGlow!.value as Vector3;
    const clear = this.#clear;
    glow.copy(clear[6]!).addScaledVector(clear[2]!, 0.9);
    glow.multiplyScalar(1 / (1 + 0.12 * over));
    const above = 1 - Math.exp(-1.3 * over);
    const around = 1 - Math.exp(-4 * over);
    now.forEach((v, i) => {
      v.copy(clear[i]!);
      if (over > 0) {
        const share = i === 3 ? 0.3 : i === 2 ? 1 : 0.8;
        v.lerp(this.#lit.copy(glow).multiplyScalar(share), i === 2 ? above : around);
      }
      // From above it is a white floor.
      if (i === 3 && below > 0) v.lerp(this.#lit.copy(glow).multiplyScalar(0.75), below);
    });
  }

  /** Fills the haze volume for this frame's camera. */
  haze(renderer: WebGLRenderer): void {
    this.#passes.air.draw(renderer, this.#air);
  }

  /** The colour of the clear sky, and the light in the air by height. */
  #paint(renderer: WebGLRenderer): void {
    this.#drawn.copy(this.light.sun);
    this.#passes.by.draw(renderer, this.#lut.by);
    this.#passes.sky.draw(renderer, this.#lut.sky);
  }

  /** Works out the light from the sky and waits for it. */
  #bounce(renderer: WebGLRenderer): void {
    const raw = new Uint16Array(WAYS * 4);
    this.#asked++;
    for (let i = 0; i < BOUNCES; i++) {
      this.clouds.light();
      this.#passes.ambient.draw(renderer, this.#ambient);
      renderer.readRenderTargetPixels(this.#ambient, 0, 0, WAYS, 1, raw);
      this.#take(raw);
      this.#clear.forEach((v, k) => v.copy(this.#coming[k]!));
    }
    this.#close();
    this.clouds.light();
    this.#passes.env.draw(renderer, this.#env);
  }

  /** The same without waiting: the answer comes a few pictures later. */
  #ask(renderer: WebGLRenderer): void {
    if (this.#waiting) return;
    this.#waiting = true;
    this.#passes.ambient.draw(renderer, this.#ambient);
    const raw = new Uint16Array(WAYS * 4);
    const ticket = ++this.#asked;
    renderer
      .readRenderTargetPixelsAsync(this.#ambient, 0, 0, WAYS, 1, raw)
      .then(() => {
        if (ticket === this.#asked) this.#take(raw);
      })
      // The graphics card was taken away. Whoever brings it back starts over anyway.
      .catch(() => undefined)
      .finally(() => {
        this.#waiting = false;
      });
  }

  #take(raw: Uint16Array): void {
    this.#coming.forEach((v, i) =>
      v.set(
        DataUtils.fromHalfFloat(raw[i * 4]!),
        DataUtils.fromHalfFloat(raw[i * 4 + 1]!),
        DataUtils.fromHalfFloat(raw[i * 4 + 2]!),
      ),
    );
  }

  get quality(): Quality {
    return this.#quality;
  }
}
