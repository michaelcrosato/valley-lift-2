import { DataUtils, Vector2, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { NOISE } from './glsl/common.ts';
import { LENS } from './lens.ts';
import { SMEAR, type Motion } from './motion.ts';
import { Pass, picture, type Uniforms } from './pass.ts';

const LEVELS = 6;
/**
 * Brightness that needs no help: the sunlit valley floor in the morning. Shade is brightened from here. At night the
 * valley floor in the moonlight has to do, or a night would look like a day.
 */
const NORMAL = 'mix(0.053, 0.0135, uNight)';

/** What a camera does to light: glare, exposure, film response, a little grain. */
export class Post {
  readonly #down: Pass;
  readonly #up: Pass;
  readonly #final: Pass;
  /** One pixel each: how wide the pupil is, now and in the last picture. */
  readonly #pupil = [picture(1, 1), picture(1, 1)];
  readonly #meter: Pass;
  #seen = -1;
  #chain: WebGLRenderTarget[] = [];
  readonly uniforms: Uniforms;
  readonly #bloom: boolean;

  /** `lens` is what sits on the glass, and `taps` how many looks at the picture a smear may cost. */
  constructor(bloom: boolean, shared: Uniforms, lens: Uniforms, motion?: Motion, taps = 0) {
    this.#bloom = bloom;
    this.uniforms = {
      uTime: shared.uTime!,
      uNoise: shared.uNoise!,
      uScreen: shared.uScreen!,
      uFrom: { value: null },
      uGlow: { value: null },
      uTexel: { value: new Vector2() },
      uExposure: { value: 4.4 },
      uBloom: { value: bloom ? 0.055 : 0 },
      uFade: { value: 1 },
      uSharp: { value: 0 },
      // A camera set for daylight takes some of the orange off a morning sun.
      uBalance: { value: [0.96, 1, 1.09] },
      uDim: { value: 0 },
      uPupil: { value: null },
      uEase: { value: 1 },
      uNight: { value: 0 },
    };
    this.#down = new Pass(
      'glare: shrink',
      `uniform sampler2D uFrom; uniform vec2 uTexel; out vec4 o;
      vec3 s(float x, float y) { return clamp(texture(uFrom, vUv + vec2(x, y) * uTexel).rgb, 0.0, 60.0); }
      void main() {
        vec3 a = s(-2., 2.), b = s(0., 2.), c = s(2., 2.), d = s(-2., 0.), e = s(0., 0.), f = s(2., 0.), g = s(-2., -2.), h = s(0., -2.), i = s(2., -2.);
        vec3 j = s(-1., 1.), k = s(1., 1.), l = s(-1., -1.), m = s(1., -1.);
        o = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
      }`,
      this.uniforms,
    );
    this.#up = new Pass(
      'glare: spread',
      `uniform sampler2D uFrom, uGlow; uniform vec2 uTexel; out vec4 o;
      vec3 s(float x, float y) { return texture(uGlow, vUv + vec2(x, y) * uTexel).rgb; }
      void main() {
        vec3 c = s(0., 0.) * 4.0 + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2.0 + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.);
        o = vec4(mix(texture(uFrom, vUv).rgb, c / 16.0, 0.62), 1.0);
      }`,
      this.uniforms,
    );
    this.#meter = new Pass(
      'pupil',
      `uniform sampler2D uFrom, uPupil; uniform float uEase, uNight; out vec4 o;
      void main() {
        // Eyes settle on what is ahead and below, and care less about the sky.
        float sum = 0.0, all = 0.0;
        for (int y = 0; y < 9; y++) for (int x = 0; x < 12; x++) {
          vec2 q = (vec2(x, y) + 0.5) / vec2(12.0, 9.0), d = (q - vec2(0.5, 0.40)) * vec2(1.5, 2.1);
          float w = exp(-dot(d, d) * 1.6), l = dot(min(textureLod(uFrom, q, 0.0).rgb, vec3(4.0)), vec3(0.2126, 0.7152, 0.0722));
          sum += w * log2(max(l, 1e-4)); all += w;
        }
        float seen = exp2(sum / all), want = clamp(pow(${NORMAL} / seen, 0.5), mix(0.85, 1.05, uNight), mix(1.9, 1.6, uNight));
        float was = texelFetch(uPupil, ivec2(0), 0).r;
        o = vec4(uEase >= 1.0 ? want : mix(was, want, uEase), seen, 0.0, 1.0);
      }`,
      this.uniforms,
    );
    this.#final = new Pass(
      'film',
      `${NOISE}
      uniform sampler2D uFrom, uGlow, uPupil; uniform vec2 uTexel, uScreen; uniform float uExposure, uBloom, uFade, uTime, uSharp, uDim, uNight; uniform vec3 uBalance;
      out vec4 o;
      // AgX by Troy Sobotka, in the fitted form by Benjamin Wrensch.
      vec3 agx(vec3 c) {
        c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * c;
        c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
        vec3 x2 = c * c, x4 = x2 * x2;
        return 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
      }
      vec3 look(vec3 c) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = pow(max(c, 0.0), vec3(1.24, 1.25, 1.27));
        l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        return l + (c - l) * 1.3;
      }
      vec3 at(vec2 uv) { return texture(uFrom, uv).rgb; }
      ${motion ? SMEAR : ''}
      ${LENS}
      void main() {
        vec3 c = at(vUv);
        bool moved = false;
        #ifdef TAPS
          moved = smear(vUv, uTexel, dither(gl_FragCoord.xy + 5.588238 * floor(fract(uTime) * 60.0)), c);
        #endif
        if (uSharp > 0.0 && !moved) {
          vec3 n = at(vUv + vec2(0.0, uTexel.y)), s = at(vUv - vec2(0.0, uTexel.y)), e = at(vUv + vec2(uTexel.x, 0.0)), w = at(vUv - vec2(uTexel.x, 0.0));
          vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
          c = clamp(c + (c * 4.0 - n - s - e - w) * uSharp * 0.25, lo, hi);
        }
        if (uBeads.x > 0.0) {
          vec3 d = lens();
          if (d.z > 0.0) {
            // Each shows half of what is ahead, upside down: the sky below, and the land on top.
            vec2 uv = clamp(vUv - d.xy * vec2(0.26, 0.46), 0.01, 0.99);
            vec3 through = uBloom > 0.0 ? texture(uGlow, uv).rgb : at(uv);
            c = mix(c, through * (1.0 - 0.34 * d.y), 0.9 * d.z);
          }
        }
        if (uBloom > 0.0) c = mix(c, texture(uGlow, vUv).rgb, uBloom);
        vec2 q = vUv - 0.5;
        c *= uBalance * uExposure * texelFetch(uPupil, ivec2(0), 0).r * mix(1.0, 0.62, smoothstep(0.12, 0.62, dot(q, q) * 1.25));
        if (uNight > 0.0) {
          // In the dark eyes go by blue and green, and lose most of the colour. Lamps are bright enough to keep theirs.
          float dim = dot(c, vec3(0.08, 0.52, 0.40));
          c = mix(c, dim * vec3(0.60, 0.88, 1.30), uNight * 0.8 * exp(-3.0 * dim));
        }
        c = look(agx(c));
        c = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
        c = sat(c);
        c = mix(c, c * 0.35, uDim) * uFade;
        float g = hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5;
        o = vec4(c + g * (0.016 * (1.0 - c) + 0.004), 1.0);
      }`,
      { ...this.uniforms, ...lens, ...motion?.uniforms },
      motion ? { TAPS: taps } : {},
    );
  }

  resize(w: number, h: number): void {
    for (const t of this.#chain) t.dispose();
    this.#chain = [];
    if (!this.#bloom) return;
    let x = w;
    let y = h;
    for (let i = 0; i < LEVELS; i++) {
      x = Math.max(2, Math.ceil(x / 2));
      y = Math.max(2, Math.ceil(y / 2));
      this.#chain.push(picture(x, y));
      this.#chain.push(picture(x, y));
    }
  }

  /** The camera jumped: be used to the light there at once. */
  cut(): void {
    this.#seen = -1;
  }

  /** For setting it up: how bright the last picture was, and how far the pupil opened. */
  reading(renderer: WebGLRenderer): { pupil: number; seen: number } {
    const px = new Uint16Array(4);
    renderer.readRenderTargetPixels(this.#pupil[0]!, 0, 0, 1, 1, px);
    return { pupil: DataUtils.fromHalfFloat(px[0]!), seen: DataUtils.fromHalfFloat(px[1]!) };
  }

  /** `night` says how far eyes have got used to the dark, 0 to 1. */
  draw(renderer: WebGLRenderer, from: WebGLRenderTarget, sharpen: number, night: number): void {
    const u = this.uniforms;
    u.uNight!.value = night;
    const texel = u.uTexel!.value as Vector2;
    if (this.#bloom) {
      let source = from;
      for (let i = 0; i < LEVELS; i++) {
        const to = this.#chain[i * 2]!;
        u.uFrom!.value = source.texture;
        texel.set(1 / source.width, 1 / source.height);
        this.#down.draw(renderer, to);
        source = to;
      }
      let glow = this.#chain[(LEVELS - 1) * 2]!;
      for (let i = LEVELS - 2; i >= 0; i--) {
        u.uFrom!.value = this.#chain[i * 2]!.texture;
        u.uGlow!.value = glow.texture;
        texel.set(1 / glow.width, 1 / glow.height);
        const to = this.#chain[i * 2 + 1]!;
        this.#up.draw(renderer, to);
        glow = to;
      }
      u.uGlow!.value = glow.texture;
    }
    // Eyes take a second or two. After a cut they are already used to it.
    const now = u.uTime!.value as number;
    const dt = now - this.#seen;
    const [was, is] = this.#pupil as [WebGLRenderTarget, WebGLRenderTarget];
    u.uFrom!.value = this.#bloom ? this.#chain[(LEVELS - 1) * 2]!.texture : from.texture;
    u.uPupil!.value = was.texture;
    u.uEase!.value = this.#seen < 0 || dt < 0 ? 1 : 1 - Math.exp(-dt / 0.8);
    this.#seen = now;
    this.#meter.draw(renderer, is);
    this.#pupil.reverse();
    u.uPupil!.value = is.texture;
    u.uFrom!.value = from.texture;
    u.uSharp!.value = sharpen;
    texel.set(1 / from.width, 1 / from.height);
    this.#final.draw(renderer, null);
  }
}
