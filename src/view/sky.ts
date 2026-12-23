import type { RedFormat } from 'three';
import {
  ClampToEdgeWrapping,
  Data3DTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RawShaderMaterial,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  UnsignedByteType,
  Vector3,
  WebGLRenderTarget,
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  type WebGLRenderer,
} from 'three';
import { hash2 } from '#kernel/index.ts';
import { AIR, FRAME, HAZE, HEAD, LAND, LIGHT, MIST, NOISE, SKY } from './glsl/common.ts';
import { Pass, type Uniforms } from './pass.ts';
import type { Quality } from './quality.ts';

const target = (
  w: number,
  h: number,
  format: typeof RGBAFormat | typeof RedFormat = RGBAFormat,
): WebGLRenderTarget =>
  new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    format,
    depthBuffer: false,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
  });

/** Puffy noise that repeats: red for the shape of a cloud, green for its ragged edge. */
const cloudNoise = (): Data3DTexture => {
  const n = 64;
  const worley = (cells: number, seed: number): Float32Array => {
    const px = new Float32Array(cells ** 3 * 3);
    for (let i = 0; i < px.length; i++) px[i] = hash2(i, seed, 900);
    const out = new Float32Array(n ** 3);
    const at = (a: number): number => (a + cells) % cells;
    for (let z = 0, o = 0; z < n; z++)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++, o++) {
          const u = (x / n) * cells;
          const v = (y / n) * cells;
          const w = (z / n) * cells;
          const iu = Math.floor(u);
          const iv = Math.floor(v);
          const iw = Math.floor(w);
          let best = 9;
          for (let c = -1; c <= 1; c++)
            for (let b = -1; b <= 1; b++)
              for (let a = -1; a <= 1; a++) {
                const k = ((at(iw + c) * cells + at(iv + b)) * cells + at(iu + a)) * 3;
                const dx = iu + a + px[k]! - u;
                const dy = iv + b + px[k + 1]! - v;
                const dz = iw + c + px[k + 2]! - w;
                const d = dx * dx + dy * dy + dz * dz;
                if (d < best) best = d;
              }
          out[o] = 1 - Math.min(1, Math.sqrt(best));
        }
    return out;
  };
  const layers = [worley(4, 1), worley(8, 2), worley(16, 3), worley(24, 4)] as const;
  const data = new Uint8Array(n ** 3 * 2);
  for (let i = 0; i < n ** 3; i++) {
    data[i * 2] = 255 * Math.min(1, layers[0][i]! * 0.62 + layers[1][i]! * 0.27 + layers[2][i]! * 0.11);
    data[i * 2 + 1] = 255 * Math.min(1, layers[1][i]! * 0.55 + layers[2][i]! * 0.28 + layers[3][i]! * 0.17);
  }
  const t = new Data3DTexture(data, n, n, n);
  t.format = RGFormat;
  t.type = UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};

const AMBIENT_SAMPLES = 128;

/** Everything overhead: the colour of the air, clouds, the light they give, and the haze between things. */
export class Sky {
  readonly mesh: Mesh;
  readonly #uniforms: Uniforms;
  readonly #quality: Quality;
  readonly #lut = { through: target(256, 64), scatter: target(32, 32), sky: target(128, 256) };
  readonly #ambient = target(6, 1);
  readonly #env = target(256, 64);
  readonly #clouds: WebGLRenderTarget;
  readonly #air: WebGLRenderTarget;
  readonly #passes: Record<'through' | 'scatter' | 'sky' | 'ambient' | 'env' | 'clouds' | 'air', Pass>;
  /** Which strip of the cloud picture is drawn next. Counts up to `#strips`, then rests. */
  #strip = 0;
  readonly #strips: number;

  constructor(quality: Quality, uniforms: Uniforms) {
    this.#uniforms = uniforms;
    this.#quality = quality;
    const { cloudSize } = quality;
    this.#clouds = target(cloudSize, cloudSize);
    this.#clouds.scissorTest = true;
    this.#strips = Math.ceil(cloudSize / 32);
    this.#air = target(quality.air[0] * 8, quality.air[1] * 4);

    Object.assign(uniforms, {
      uSun: { value: new Vector3(0.6, 0.35, 0.6).normalize() },
      uSunLight: { value: new Vector3(1, 1, 1) },
      uHaze: { value: 2.6 },
      uMist: { value: 0.0011 },
      uCover: { value: 0.46 },
      uAmbient: { value: Array.from({ length: 6 }, () => new Vector3(0.2, 0.25, 0.3)) },
      uTransmittance: { value: this.#lut.through.texture },
      uScatter: { value: this.#lut.scatter.texture },
      uSky: { value: this.#lut.sky.texture },
      uClouds: { value: this.#clouds.texture },
      uEnv: { value: this.#env.texture },
      uAir: { value: this.#air.texture },
      uAirSize: {
        value: [quality.air[0], quality.air[1], 0.5 / quality.air[0], 0.5 / quality.air[1]],
      },
      uCloudNoise: { value: cloudNoise() },
      uRayX: { value: new Vector3() },
      uRayY: { value: new Vector3() },
      uRayZ: { value: new Vector3() },
    } satisfies Uniforms);

    const air = FRAME + AIR;
    this.#passes = {
      through: new Pass(
        'air: light left',
        `${air} out vec4 o;
        void main() {
          float c = vUv.x * 2.0 - 1.0, h = vUv.y * (RT - RG);
          vec3 p = vec3(0.0, RG + max(h, 0.001), 0.0), d = vec3(sqrt(max(0.0, 1.0 - c * c)), c, 0.0);
          if (hitSphere(p, d, RG) > 0.0) { o = vec4(0.0); return; }
          float far = hitSphere(p, d, RT), ds = far / 48.0;
          vec3 sum = vec3(0.0), ray, ext; float mie;
          for (int i = 0; i < 48; i++) {
            airAt(length(p + d * ds * (float(i) + 0.5)) - RG, ray, mie, ext);
            sum += ext * ds;
          }
          o = vec4(exp(-sum), 1.0);
        }`,
        uniforms,
      ),
      scatter: new Pass(
        'air: light scattered many times',
        `${air} out vec4 o;
        void main() {
          float c = vUv.x * 2.0 - 1.0, h = max(vUv.y * (RT - RG), 0.001);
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
        void main() {
          float u = vUv.x * vUv.x, v = vUv.y * 2.0 - 1.0, el = sign(v) * v * v * 0.5 * PI, az = u * PI;
          vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
          vec3 p = vec3(0.0, RG + 0.12, 0.0), sun = vec3(sqrt(1.0 - uSun.y * uSun.y), uSun.y, 0.0);
          float ground = hitSphere(p, d, RG), far = ground > 0.0 ? ground : hitSphere(p, d, RT);
          float c = dot(d, sun), pr = phaseRay(c), pm = phaseMie(c);
          vec3 L = vec3(0.0), T = vec3(1.0), ray, ext; float mie, prev = 0.0;
          for (int i = 0; i < 40; i++) {
            float x = (float(i) + 1.0) / 40.0, t = far * x * x, ds = t - prev;
            vec3 q = p + d * (prev + ds * 0.4);
            float l = length(q), sc = dot(q / l, sun);
            airAt(l - RG, ray, mie, ext);
            vec3 st = exp(-ext * ds);
            vec3 s = (ray * pr + mie * pm) * sunThrough(l - RG, sc) + (ray + mie) * manyScatter(l - RG, sc);
            L += T * s * (1.0 - st) / ext;
            T *= st;
            prev = t;
          }
          if (ground > 0.0) L += T * GROUND_ALBEDO / PI * sunThrough(0.0, sun.y) * sun.y;
          o = vec4(L * PI, 1.0);
        }`,
        uniforms,
      ),
      ambient: new Pass(
        'light from the sky, six ways',
        `${FRAME + SKY + AIR} out vec4 o;
        void main() {
          int k = int(gl_FragCoord.x);
          vec3 n = k == 0 ? vec3(1, 0, 0) : k == 1 ? vec3(-1, 0, 0) : k == 2 ? vec3(0, 1, 0) : k == 3 ? vec3(0, -1, 0) : k == 4 ? vec3(0, 0, 1) : vec3(0, 0, -1);
          vec3 t = abs(n.y) > 0.5 ? vec3(1, 0, 0) : vec3(0, 1, 0), b = cross(n, t), sum = vec3(0.0);
          vec3 bounce = GROUND_ALBEDO * (uSunLight * uSun.y * 0.7 + skyAt(vec3(0, 1, 0)) * 0.8);
          for (int i = 0; i < ${AMBIENT_SAMPLES}; i++) {
            float a = 2.0 * PI * fract(float(i) * 0.61803399), r2 = (float(i) + 0.5) / ${AMBIENT_SAMPLES}.0, r = sqrt(r2);
            vec3 d = normalize(t * r * cos(a) + b * r * sin(a) + n * sqrt(1.0 - r2));
            vec4 cl = cloudsAt(d);
            vec3 up = skyAt(d) * (1.0 - cl.a) + cl.rgb;
            // Hills stand all round, so light from near the horizon comes off them.
            sum += mix(bounce * 1.2, up, smoothstep(0.02, 0.2, d.y));
          }
          o = vec4(sum / ${AMBIENT_SAMPLES}.0, 1.0);
        }`,
        uniforms,
      ),
      env: new Pass(
        'blurred sky for reflections',
        `${FRAME + SKY + AIR} out vec4 o;
        uniform vec3 uAmbient[6];
        vec3 around(vec3 d) {
          vec4 cl = cloudsAt(d);
          vec3 up = min(skyAt(d), vec3(6.0)) * (1.0 - cl.a) + cl.rgb;
          vec3 land = GROUND_ALBEDO * (uSunLight * uSun.y + uAmbient[2]);
          return mix(mix(land, skyAt(vec3(d.x, 0.03, d.z)) * 0.5, 0.25 + 0.4 * smoothstep(-0.3, 0.0, d.y)), up, smoothstep(0.0, 0.12, d.y));
        }
        void main() {
          float k = floor(vUv.x * 4.0);
          vec3 r = octDir(vec2(fract(vUv.x * 4.0), vUv.y));
          float rough = (k + 0.6) / 4.0, a = rough * rough;
          vec3 t = normalize(abs(r.y) < 0.9 ? cross(vec3(0, 1, 0), r) : cross(vec3(1, 0, 0), r)), b = cross(r, t), sum = vec3(0.0);
          float weight = 0.0;
          for (int i = 0; i < 64; i++) {
            float x = (float(i) + 0.5) / 64.0, ph = 2.0 * PI * fract(float(i) * 0.61803399);
            float c = sqrt((1.0 - x) / (1.0 + (a * a - 1.0) * x)), s = sqrt(1.0 - c * c);
            vec3 h = t * s * cos(ph) + b * s * sin(ph) + r * c, l = reflect(-r, h);
            float nl = dot(r, l);
            if (nl > 0.0) { sum += around(l) * nl; weight += nl; }
          }
          o = vec4(sum / weight, 1.0);
        }`,
        uniforms,
      ),
      clouds: new Pass(
        'clouds',
        `${FRAME + NOISE + AIR + SKY}
        out vec4 o;
        uniform sampler3D uCloudNoise;
        uniform float uCover;
        uniform vec3 uAmbient[6];
        const float BASE = 1550.0, TOP = 2750.0;
        // Whether there was any cloud at the last place asked about, before its edge was frayed.
        bool inCloud;
        float shape(vec3 p, bool fine) {
          inCloud = false;
          float h = (p.y - BASE) / (TOP - BASE);
          if (h < 0.0 || h > 1.0) return 0.0;
          float a = textureLod(uNoise, p.xz / 21000.0 + 0.37, 0.0).r, b = textureLod(uNoise, p.xz / 7300.0 + 0.11, 0.0).g;
          float cover = sat((a * 0.55 + b * 0.45 - (1.0 - uCover)) * 3.4);
          if (cover <= 0.0) return 0.0;
          float tall = mix(0.28, 1.0, cover * a);
          float body = smoothstep(0.0, 0.09, h) * smoothstep(tall, tall * 0.35, h);
          float n = textureLod(uCloudNoise, p / vec3(2900.0, 2300.0, 2900.0), 0.0).r;
          float d = sat((n - (1.0 - cover * body)) / max(cover * body, 0.02));
          if (d <= 0.0) return 0.0;
          inCloud = true;
          if (fine) {
            // Bulges on bulges: a cumulus is crisp at the top and frays below.
            float e = textureLod(uCloudNoise, p / 690.0 + n * 0.2, 0.0).g, e2 = textureLod(uCloudNoise, p / 217.0, 0.0).g;
            d = sat((d - (1.0 - mix(e, e2, 0.36)) * 0.62 * (1.0 - d * 0.55)) / mix(0.5, 0.26, h));
          }
          return d * (0.35 + 0.65 * h);
        }
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float r = length(q);
          if (r > 1.01) { o = vec4(0.0); return; }
          float el = max((1.0 - sqrt(max(1.0 - 4.0 * CLOUD_BEND * (1.0 - r), 0.0))) / (2.0 * CLOUD_BEND), 0.004);
          vec2 around = normalize(q + 1e-6) * cos(el);
          vec3 d = vec3(around.x, sin(el), around.y);
          // Distance to the cloud layer over a round earth.
          vec3 eye = vec3(0.0, RG * 1000.0 + 120.0, 0.0);
          float t0 = hitSphere(eye, d, RG * 1000.0 + BASE), t1 = hitSphere(eye, d, RG * 1000.0 + TOP);
          // Long strides through clear air, then a step back and short ones through the cloud.
          float end = t0 + min(t1 - t0, 9000.0), stride = (end - t0) / float(STEPS), ds = stride * 0.2;
          float t = t0 + ds * dither(gl_FragCoord.xy);
          int clearFor = 9;
          vec3 L = vec3(0.0); float T = 1.0, seen = 0.0, seenW = 0.0;
          float c = dot(d, uSun);
          float ph = mix(phaseMie(c) * 0.55, 1.0 / (4.0 * PI), 0.45) + 0.05 * pow(sat(c), 24.0);
          vec3 sunIn = sunThrough(2.2, uSun.y) * PI;
          for (int i = 0; i < STEPS * 5 && t < end; i++) {
            vec3 w = eye + d * t;
            vec3 p = vec3(w.x, length(w) - RG * 1000.0, w.z);
            if (clearFor > 5) {
              if (shape(p, false) > 0.0) { t -= stride * 0.8; clearFor = 0; } else t += stride;
              continue;
            }
            float dens = shape(p, true);
            clearFor = inCloud ? 0 : clearFor + 1;
            if (dens > 0.0) {
              float od = 0.0, s = 45.0;
              vec3 l = p;
              for (int k = 0; k < 5; k++) { l += uSun * s; od += shape(l, k < 2) * s; s *= 1.7; }
              float ext = dens * 0.021;
              float beer = exp(-od * 0.021) + 0.32 * exp(-od * 0.0052) + 0.1 * exp(-od * 0.0013);
              float powder = 1.0 - 0.7 * exp(-dens * 5.0) * (1.0 - sat(c));
              float h = (p.y - BASE) / (TOP - BASE);
              vec3 amb = mix(uAmbient[3] * 1.3 + uAmbient[2] * 0.25, uAmbient[2], sat(0.25 + h)) * 0.72;
              vec3 S = sunIn * (ph * beer * powder + 0.15 * exp(-od * 0.0042)) + amb * (0.35 + 0.65 * h);
              float st = exp(-ext * ds);
              L += T * S * (1.0 - st);
              seen += t * T * (1.0 - st); seenW += T * (1.0 - st);
              T *= st;
              if (T < 0.01) break;
            }
            t += ds;
          }
          // Far clouds sink into the haze.
          float km = seenW > 0.0 ? seen / seenW / 1000.0 : 0.0;
          float clear = exp(-km * 0.028 * (0.6 + 0.4 * uHaze));
          float a = (1.0 - T) ;
          L = L * clear + skyAt(vec3(d.x, max(d.y, 0.02), d.z)) * a * (1.0 - clear);
          // Thin ice cloud far above.
          vec2 hi = d.xz / max(d.y, 0.05) * 9000.0;
          float wisp = textureLod(uNoise, hi / vec2(52000.0, 21000.0) + 0.2, 0.0).r * textureLod(uNoise, hi / vec2(9000.0, 23000.0), 0.0).g;
          float ice = smoothstep(0.34, 0.95, wisp) * 0.4 * smoothstep(0.02, 0.3, d.y);
          vec3 iceL = sunThrough(9.0, uSun.y) * PI * (0.055 + 0.4 * phaseMie(c)) + uAmbient[2] * 0.2;
          L += iceL * ice * (1.0 - a);
          a += ice * (1.0 - a);
          o = vec4(L, a);
        }`,
        uniforms,
        { STEPS: quality.cloudSteps },
      ),
      air: new Pass(
        'haze between things',
        `${FRAME + NOISE + LAND + AIR + MIST + LIGHT + HAZE}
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
              vec3 s = ((ray * pr + mie * pm) * 1e-3 + fog * pf) * sunThrough(h, uSun.y) * PI * sun + (ray + mie) * 1e-3 * manyScatter(h, uSun.y) * PI + fog * amb;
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
        void main() {
          vec3 d = normalize(uRayZ + uRayX * vQ.x + uRayY * vQ.y);
          vec3 L = skyAt(d);
          float c = dot(d, uSun);
          float disc = smoothstep(0.99996, 0.999985, c);
          vec4 cl = cloudsAt(d);
          L += uSunLight * disc * 260.0 * smoothstep(-0.01, 0.01, d.y);
          L = L * (1.0 - cl.a) + cl.rgb;
          // The far end of the haze volume, for its mist only: the sky picture already has the clear air.
          float low = smoothstep(0.14, 0.0, d.y);
          if (low > 0.0) {
            vec4 a = airBetween(gl_FragCoord.xy / uScreen, AIR_FAR);
            L = mix(L, L * a.a + a.rgb, low * 0.85);
          }
          o = vec4(L, 1.0);
        }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
  }

  /** Redraws the sky for a new sun or new haze. Rare, so it can take its time. */
  setSun(renderer: WebGLRenderer, sun: Vector3): void {
    const u = this.#uniforms;
    (u.uSun!.value as Vector3).copy(sun);
    (u.uSunLight!.value as Vector3).copy(this.#sunlight(sun.y, u.uHaze!.value as number));
    this.#passes.through.draw(renderer, this.#lut.through);
    this.#passes.scatter.draw(renderer, this.#lut.scatter);
    this.#passes.sky.draw(renderer, this.#lut.sky);
    this.#clouds.scissor.set(0, 0, this.#clouds.width, this.#clouds.height);
    renderer.setRenderTarget(this.#clouds);
    renderer.setClearColor(0, 0);
    renderer.clear();
    this.#bounce(renderer);
    this.#strip = 0;
  }

  /** Draws the next strip of clouds, if any are left. Returns how much is done, 0 to 1. */
  cloudStep(renderer: WebGLRenderer, strips = 1): number {
    if (this.#strip < this.#strips) {
      this.#clouds.scissor.set(0, this.#strip * 32, this.#clouds.width, 32 * strips);
      this.#passes.clouds.draw(renderer, this.#clouds);
      this.#strip += strips;
      if (this.#strip >= this.#strips) this.#bounce(renderer);
    }
    return Math.min(1, this.#strip / this.#strips);
  }

  /** Fills the haze volume for this frame's camera. */
  haze(renderer: WebGLRenderer): void {
    this.#passes.air.draw(renderer, this.#air);
  }

  #bounce(renderer: WebGLRenderer): void {
    this.#passes.ambient.draw(renderer, this.#ambient);
    const raw = new Uint16Array(6 * 4);
    renderer.readRenderTargetPixels(this.#ambient, 0, 0, 6, 1, raw);
    const out = this.#uniforms.uAmbient!.value as Vector3[];
    for (let i = 0; i < 6; i++)
      out[i]!.set(
        DataUtils.fromHalfFloat(raw[i * 4]!),
        DataUtils.fromHalfFloat(raw[i * 4 + 1]!),
        DataUtils.fromHalfFloat(raw[i * 4 + 2]!),
      );
    this.#passes.env.draw(renderer, this.#env);
  }

  /** What is left of the sunlight at ground level, by the same sums as the shader. */
  #sunlight(sunY: number, haze: number): Vector3 {
    const RG = 6360;
    const y0 = RG + 0.1;
    const c = sunY;
    const s = Math.sqrt(1 - c * c);
    const far = -y0 * c + Math.sqrt(y0 * y0 * c * c + 6460 ** 2 - y0 * y0);
    const sum = [0, 0, 0];
    const n = 400;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * far;
      const h = Math.hypot(s * t, y0 + c * t) - RG;
      const dm = Math.exp(-h / 1.05) * haze;
      const dr = Math.exp(-h / 8);
      const oz = Math.max(0, 1 - Math.abs(h - 25) / 15);
      [5.802, 13.558, 33.1].forEach((r, k) => {
        sum[k]! += ((r * dr + 4.496 * dm + [0.65, 1.881, 0.085][k]! * oz) * 1e-3 * far) / n;
      });
    }
    return new Vector3(Math.exp(-sum[0]!), Math.exp(-sum[1]!), Math.exp(-sum[2]!));
  }

  get quality(): Quality {
    return this.#quality;
  }
}
