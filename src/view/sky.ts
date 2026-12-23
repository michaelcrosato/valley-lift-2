import {
  ClampToEdgeWrapping,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RawShaderMaterial,
  RGBAFormat,
  Vector3,
  WebGLRenderTarget,
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  type WebGLRenderer,
} from 'three';
import { AIR, FRAME, HAZE, HEAD, LAND, LIGHT, MIST, NOISE, SKY } from './glsl/common.ts';
import { Clouds } from './clouds.ts';
import { Pass, type Uniforms } from './pass.ts';
import type { Quality } from './quality.ts';

const target = (w: number, h: number): WebGLRenderTarget =>
  new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    format: RGBAFormat,
    depthBuffer: false,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
  });

const AMBIENT_SAMPLES = 128;

/** Everything overhead: the colour of the air, clouds, the light they give, and the haze between things. */
export class Sky {
  readonly mesh: Mesh;
  readonly #uniforms: Uniforms;
  readonly #quality: Quality;
  readonly #lut = { through: target(256, 64), scatter: target(32, 32), sky: target(128, 256) };
  readonly #ambient = target(6, 1);
  readonly #env = target(256, 64);
  readonly clouds: Clouds;
  readonly #air: WebGLRenderTarget;
  readonly #passes: Record<'through' | 'scatter' | 'sky' | 'ambient' | 'env' | 'air', Pass>;

  constructor(quality: Quality, uniforms: Uniforms) {
    this.#uniforms = uniforms;
    this.#quality = quality;
    this.clouds = new Clouds(quality, uniforms);
    this.#air = target(quality.air[0] * 8, quality.air[1] * 4);

    Object.assign(uniforms, {
      uSun: { value: new Vector3(0.6, 0.35, 0.6).normalize() },
      uSunLight: { value: new Vector3(1, 1, 1) },
      uHaze: { value: 2.6 },
      uMist: { value: 0.0011 },
      uDamp: { value: 0.00005 },
      uAmbient: { value: Array.from({ length: 6 }, () => new Vector3(0.2, 0.25, 0.3)) },
      uTransmittance: { value: this.#lut.through.texture },
      uScatter: { value: this.#lut.scatter.texture },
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
          sum /= ${AMBIENT_SAMPLES}.0;
          // The eye gets used to the blue of the shade. A camera does not, and grey stone would come out violet.
          o = vec4(mix(sum, vec3(dot(sum, vec3(0.2126, 0.7152, 0.0722))), 0.3), 1.0);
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
        uniform sampler2D uCloudsBefore;
        uniform float uCloudsNew;
        void main() {
          vec3 d = normalize(uRayZ + uRayX * vQ.x + uRayY * vQ.y);
          vec3 L = skyAt(d);
          float c = dot(d, uSun);
          float disc = smoothstep(0.99996, 0.999985, c);
          vec4 cl = cloudsAt(d);
          if (uCloudsNew < 1.0) cl = mix(cloudDisc(uCloudsBefore, d, uCloudsGone.zw), cl, uCloudsNew);
          // Only thin cloud lets the disc itself be seen.
          L += uSunLight * disc * 260.0 * smoothstep(-0.01, 0.01, d.y) * smoothstep(0.05, 0.5, 1.0 - cl.a);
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
    this.clouds.renew();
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

  /** What has to be drawn up there between two frames. */
  work(renderer: WebGLRenderer): void {
    const waiting = this.clouds.done < 1;
    this.clouds.work(renderer);
    // Clouds are part of the light, so the first picture of them changes it.
    if (waiting && this.clouds.done >= 1) this.#bounce(renderer);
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
