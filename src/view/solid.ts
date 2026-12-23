import {
  CustomBlending,
  DoubleSide,
  FrontSide,
  Group,
  InstancedMesh,
  Mesh,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector2,
  type BufferGeometry,
  type RawShaderMaterial,
  type Side,
  type Texture,
  type Vector4,
} from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Assets } from './assets.ts';
import type { Uniforms } from './pass.ts';
import type { Reach, Stage } from './stage.ts';

/** Repeating surfaces, in the order assets/blender/solid.py numbers them, and how many metres one tile covers. */
const SURFACES = [
  ['paint', 1],
  ['metal', 1],
  ['canvas', 0.5],
  ['planks', 1.2],
  ['iron', 1],
  ['plaster', 2],
  ['slate', 1.6],
  ['stone', 1.6],
  ['concrete', 2],
  ['matting', 0.8],
  ['sack', 0.5],
  ['rubber', 0.5],
  ['cloth', 0.3],
  ['worn', 1],
  ['timber', 1],
  ['shingle', 1.5],
  ['drystone', 1.5],
  ['boulder', 2.2],
  ['hay', 0.8],
] as const;

const PLACE = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec4 _surf;
uniform vec2 uFlag; // where the waves in it are, and how lively it is, 0 to 1
#ifdef INSTANCED
in mat4 instanceMatrix;
#endif
#ifdef BONES
in float aBone;
uniform mat4 uBones[BONES];
#endif
// Every copy can be a little lighter, darker or warmer. That sits in the corner of its matrix, which is empty otherwise.
vec3 ownTint = vec3(1.0);
mat4 place() {
  mat4 m = modelMatrix;
  #ifdef INSTANCED
  mat4 own = instanceMatrix;
  ownTint += vec3(own[0].w, own[1].w, own[2].w);
  own[0].w = own[1].w = own[2].w = 0.0;
  m = m * own;
  #endif
  #ifdef BONES
  m = m * uBones[int(aBone + 0.5)];
  #endif
  return m;
}
// A flag is held at z = 0 and free at the other end. Waves run out along it, higher the further they get, and in a weak
// wind it sags and folds up against its pole.
vec3 fly(vec3 p, inout vec3 n) {
  if (abs(_surf.w - 0.831) > 0.02) return p;
  float out_ = -p.z, live = uFlag.y;
  vec2 k = vec2(2.7, 5.9), a = vec2(0.135, 0.058) * mix(0.6, 1.0, live);
  vec2 w = k * out_ - uFlag.x * vec2(1.0, 1.7) + p.y * vec2(0.5, -1.1);
  float bend = dot(a, sin(w)), along = bend + out_ * dot(a * k, cos(w)), down = out_ * dot(a * vec2(0.5, -1.1), cos(w));
  n = normalize(vec3(1.0, -down, along)) * sign(n.x);
  p.x += out_ * bend;
  p.z *= mix(0.42, 0.97, live);
  p.y -= out_ * (1.0 - live) * 0.85 + out_ * out_ * 0.035;
  return p;
}
// Canvas breathes in the breeze and beats under a rotor.
vec3 flap(vec3 p, vec3 n) {
  if (abs(_surf.w - 0.667) > 0.02) return p;
  float w = length(washAt(p)), t = uTime;
  float a = 0.006 + 0.012 * length(breezeAt(p.xz, 0.0)) * 5.0 + 0.055 * w;
  return p + n * a * (sin(p.x * 3.1 + p.y * 2.3 + t * (2.0 + 17.0 * w)) + 0.6 * sin(p.z * 4.3 - p.y * 3.7 - t * (2.7 + 23.0 * w)));
}
`;

const VERTEX = /* glsl */ `
${PLACE}
in vec2 uv;
in vec4 color;
out vec3 vP;
out vec3 vN;
out vec2 vUv;
out vec4 vTint;
flat out vec4 vSurf;
out float vRough;
#ifdef RANGE
uniform vec4 uRange; // comes in between the first two distances and goes between the other two
out float vFade;
#endif
void main() {
  mat4 m = place();
  #ifdef RANGE
  float away = distance(m[3].xyz, uEye);
  vFade = min(smoothstep(uRange.x, uRange.y, away), 1.0 - smoothstep(uRange.z, uRange.w, away));
  if (vFade <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  #endif
  vec3 own = normal, at = fly(position, own);
  vN = mat3(m) * own;
  vP = flap((m * vec4(at, 1.0)).xyz, normalize(vN));
  vUv = uv;
  vTint = vec4(pow(color.rgb, vec3(2.2)) * ownTint, color.a);
  vSurf = _surf;
  vRough = _surf.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

const SHADOW_VERTEX = /* glsl */ `
${PLACE}
void main() {
  mat4 m = place();
  vec3 own = normal, at = fly(position, own);
  gl_Position = projectionMatrix * viewMatrix * vec4(flap((m * vec4(at, 1.0)).xyz, normalize(mat3(m) * own)), 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2DArray uSurfColour;
uniform sampler2DArray uSurfShape;
uniform float uSurfSize[${SURFACES.length}];
#ifdef SKIN
uniform sampler2D uSkinColour;
uniform sampler2D uSkinShape;
#endif
uniform float uGlow;
in vec3 vP;
in vec3 vN;
in vec2 vUv;
in vec4 vTint;
flat in vec4 vSurf;
in float vRough;
#ifdef RANGE
in float vFade;
#endif

// Bends the normal by a slope from a picture, working out which way the picture lies from how it changes on screen.
vec3 bend(vec3 n, vec2 uv, vec2 s) {
  vec3 px = dFdx(vP), py = dFdy(vP), a = cross(py, n), b = cross(n, px);
  vec2 tx = dFdx(uv), ty = dFdy(uv);
  vec3 t = a * tx.x + b * ty.x, u = a * tx.y + b * ty.y;
  float k = inversesqrt(max(max(dot(t, t), dot(u, u)), 1e-20));
  return normalize((t * s.x + u * s.y) * k + n * sqrt(max(1.0 - dot(s, s), 0.05)));
}

void main() {
  #ifdef RANGE
  if (dither(gl_FragCoord.xy) > vFade) discard;
  #endif
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  int layer = int(vSurf.x * 255.0 + 0.5);
  vec3 albedo;
  float rough;
  vec2 s;
  #ifdef SKIN
  if (layer >= ${SURFACES.length}) {
    vec3 q = texture(uSkinShape, vUv).rgb;
    albedo = texture(uSkinColour, vUv).rgb;
    rough = q.b;
    s = q.rg * 2.0 - 1.0;
  } else
  #endif
  {
    layer = min(layer, ${SURFACES.length - 1});
    vec3 at = vec3(vUv / uSurfSize[layer], float(layer)), q = texture(uSurfShape, at).rgb;
    albedo = texture(uSurfColour, at).rgb * vTint.rgb;
    rough = vRough + q.b - 0.5;
    s = q.rg * 2.0 - 1.0;
  }
  s *= 1.0 - smoothstep(60.0, 260.0, dist);
  n = bend(n, vUv, s);
  // Shine flickers where the surface is finer than a pixel, so roughen it there.
  vec3 dn = fwidth(n);
  rough = sqrt(sqrt(clamp(pow(clamp(rough, 0.05, 1.0), 4.0) + min(dot(dn, dn) * 0.25, 0.18), 0.0, 1.0)));

  bool cloth = vSurf.w > 0.6 && vSurf.w < 0.9;
  float sun = farLight(vP) * nearShadow(vP, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0));
  vec3 c = lit(Surface(albedo, rough, vSurf.z, n, vTint.a, cloth ? 0.22 : 0.0, 1.0), vP, v, sun);
  if (abs(vSurf.w - 0.333) < 0.02) c = c * 0.4 + vTint.rgb * uGlow * 5.0;
  o = finish(c, dist);
}
`;

const GLASS = /* glsl */ `
in vec3 vP;
in vec3 vN;
in vec2 vUv;
in vec4 vTint;
flat in vec4 vSurf;
in float vRough;
void main() {
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float nv = max(dot(n, v), 0.02), F = 0.045 + 0.955 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(-v, n);
  vec4 cl = cloudsAt(r);
  vec3 sky = r.y > 0.0 ? skyAt(r) * (1.0 - cl.a) + cl.rgb : roughSky(r, 0.3);
  float sun = farLight(vP) * nearShadow(vP, n);
  vec3 h = normalize(v + uSun);
  float a2 = 0.0004, nh = sat(dot(n, h)), d = nh * nh * (a2 - 1.0) + 1.0;
  vec3 c = sky * F * mix(0.55, 1.0, vTint.a) + min(uSunLight * sun * a2 / (d * d) * F * 0.25, vec3(26.0));
  float alpha = mix(gl_FrontFacing ? 0.34 : 0.10, 1.0, F);
  c += vTint.rgb * ambientAt(n) * alpha * 0.6;
  vec4 a = airBetween(gl_FragCoord.xy / uScreen, dist);
  o = vec4(c * a.a + a.rgb * alpha, alpha);
}
`;

export interface Skin {
  readonly colour: Texture;
  readonly shape: Texture;
}

export interface SolidOptions {
  readonly skin?: Skin;
  readonly instanced?: boolean;
  /** Number of bones. The geometry needs an `aBone` attribute, and the uniforms a `uBones` array. */
  readonly bones?: number;
  readonly uniforms?: Uniforms;
  readonly side?: Side;
  /** For copies at many distances: they fade in between the first two of these distances, and out between the others. */
  readonly range?: Vector4;
}

/** A model ready to draw: move `root`, or any part by its name. */
export interface Built {
  readonly root: Group;
  readonly part: (name: string) => Object3D;
}

/** Draws everything people made: helicopters, tents, houses, crates. One material for all of them. */
export class Solids {
  /** Brightness of lamps, for all solids made from here. */
  readonly glow = { value: 1 };
  readonly #stage: Stage;
  readonly #uniforms: Uniforms;
  /** For models without a flag. One that has a flag brings its own `uFlag`. */
  readonly #calm = { value: new Vector2(0, 0) };

  constructor(stage: Stage, colour: Texture, shape: Texture) {
    this.#stage = stage;
    this.#uniforms = {
      uSurfColour: { value: colour },
      uSurfShape: { value: shape },
      uSurfSize: { value: SURFACES.map((s) => s[1]) },
      uGlow: this.glow,
      uFlag: this.#calm,
    };
  }

  material(o: SolidOptions = {}): RawShaderMaterial {
    return this.#stage.material({
      name: 'solid',
      vertex: VERTEX,
      fragment: FRAGMENT,
      side: o.side ?? FrontSide,
      uniforms: {
        ...this.#uniforms,
        ...(o.skin ? { uSkinColour: { value: o.skin.colour }, uSkinShape: { value: o.skin.shape } } : {}),
        ...(o.range ? { uRange: { value: o.range } } : {}),
        ...o.uniforms,
      },
      defines: { ...defines(o), ...(o.range ? { RANGE: 1 } : {}) },
    });
  }

  glass(o: SolidOptions = {}): RawShaderMaterial {
    const m = this.#stage.material({
      name: 'glass',
      vertex: VERTEX,
      fragment: GLASS,
      side: DoubleSide,
      transparent: true,
      uniforms: { uFlag: this.#calm, ...o.uniforms },
      defines: defines(o),
    });
    m.blending = CustomBlending;
    m.blendSrc = OneFactor;
    m.blendDst = OneMinusSrcAlphaFactor;
    return m;
  }

  shadow(o: SolidOptions = {}): RawShaderMaterial {
    return this.#stage.shadowMaterial({
      name: 'solid',
      vertex: SHADOW_VERTEX,
      defines: defines(o),
      uniforms: { uFlag: this.#calm, ...o.uniforms },
    });
  }

  /**
   * Makes a drawable copy of a model, or of `only` some of its top parts. Copies share their shapes and textures. Parts
   * named in `quiet` cast no shadow.
   */
  build(
    model: GLTF,
    o: SolidOptions & { reach?: Reach; quiet?: readonly string[]; only?: readonly string[] } = {},
  ): Built {
    const solid = this.material(o);
    const glass = this.glass(o);
    const shadow = this.shadow(o);
    const parts = new Map<string, Object3D>();
    const copy = (from: Object3D): Object3D => {
      const see = from.name.endsWith('-glass');
      const to =
        from instanceof Mesh
          ? new Mesh(from.geometry as BufferGeometry, see ? glass : solid)
          : new Object3D();
      to.name = from.name;
      to.position.copy(from.position);
      if (see) to.renderOrder = 5;
      parts.set(from.name, to);
      if (to instanceof Mesh && !see && !o.quiet?.includes(from.name))
        this.#stage.cast(new Mesh(to.geometry as BufferGeometry, shadow), to, o.reach);
      for (const c of from.children) to.add(copy(c));
      return to;
    };
    const root = new Group();
    for (const c of model.scene.children) if (o.only?.includes(c.name) !== false) root.add(copy(c));
    return {
      root,
      part(name) {
        const p = parts.get(name);
        if (!p)
          throw new Error(`The model has no part called "${name}". It has: ${[...parts.keys()].join(', ')}`);
        return p;
      },
    };
  }

  /**
   * Many copies of one part of a model, each with its own place. The last number of the first three columns of a copy's
   * matrix makes it redder, greener or bluer than the model: 0 leaves it as it is, 0.1 is a tenth more.
   */
  many(model: GLTF, part: string, count: number, reach?: Reach, range?: Vector4): InstancedMesh {
    const from = model.scene.getObjectByName(part);
    if (!(from instanceof Mesh)) throw new Error(`The model has no shape called "${part}".`);
    const geometry = from.geometry as BufferGeometry;
    const mesh = new InstancedMesh(
      geometry,
      this.material({ instanced: true, ...(range ? { range } : {}) }),
      count,
    );
    mesh.frustumCulled = false;
    const twin = new InstancedMesh(geometry, this.shadow({ instanced: true }), 0);
    twin.instanceMatrix = mesh.instanceMatrix;
    twin.frustumCulled = false;
    this.#stage.cast(twin, mesh, reach);
    // The number shown changes over time. Keep the shadow's the same.
    mesh.onBeforeRender = () => {
      twin.count = mesh.count;
    };
    twin.count = count;
    return mesh;
  }
}

const defines = (o: SolidOptions): Record<string, string | number> => ({
  ...(o.skin ? { SKIN: 1 } : {}),
  ...(o.instanced ? { INSTANCED: 1 } : {}),
  ...(o.bones ? { BONES: o.bones } : {}),
});

const made = new WeakMap<Stage, Promise<Solids>>();

/** The one set of solid materials for this picture. */
export const solidsFor = (stage: Stage, assets: Assets): Promise<Solids> => {
  let s = made.get(stage);
  if (!s) {
    const { groundSize, anisotropy } = stage.quality;
    const size = Math.min(512, groundSize);
    const pile = (kind: string, colour: boolean): Promise<Texture> =>
      assets.stack(
        stage.renderer,
        SURFACES.map(([n]) => `surfaces/${n}-${kind}.avif`),
        size,
        colour,
        anisotropy,
      );
    s = Promise.all([pile('colour', true), pile('shape', false)]).then(([c, n]) => new Solids(stage, c, n));
    made.set(stage, s);
  }
  return s;
};
