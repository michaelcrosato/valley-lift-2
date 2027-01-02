import {
  BufferAttribute,
  BufferGeometry,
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
  Vector3,
  Vector4,
  type RawShaderMaterial,
  type Side,
  type Texture,
} from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Assets } from './assets.ts';
import type { Lamp } from './lamps.ts';
import { ORDER } from './order.ts';
import type { Shape } from './mould.ts';
import { PANES } from './panes.ts';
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
  ['squared', 2.4],
  ['hair', 0.12],
  ['knit', 0.12],
  ['flesh', 0.12],
  ['leather', 0.3],
  ['oilskin', 0.4],
  ['fleece', 0.12],
] as const;

/** So many coats of paint can lie on a skin at once, each over the one before it. */
export const COATS = 3;

const PLACE = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec4 _surf;
uniform vec2 uFlag; // where the waves in it are, and how lively it is, 0 to 1
#ifdef INSTANCED
in mat4 instanceMatrix;
#endif
#ifdef BONES
in vec4 _bone; // up to four bones that move this corner, and how much each of them does
in vec4 _part;
uniform mat4 uBones[BONES];
#endif
#ifdef COUNTED
in vec4 _during; // which count, and from which to which number of it this is there
uniform vec4 uCounts;
bool there() {
  float n = uCounts[int(_during.x + 0.5)];
  return n > _during.y - 0.5 && n < _during.z + 0.5;
}
flat out float vAge; // how many have come after it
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
  ivec4 b = ivec4(_bone + 0.5);
  m = m * (uBones[b.x] * _part.x + uBones[b.y] * _part.y + uBones[b.z] * _part.z + uBones[b.w] * _part.w);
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
#ifdef SKIN
uniform vec4 uKink; // how far the tail is bent, down and to the right in radians, how crumpled it is there, and how sooty
uniform vec3 uFold; // where: how high, and from where to where behind the middle
// Dents, a hand or two deep, as three waves that run across each other. The nose and the belly get the worst of it.
vec3 dent(vec3 p, inout vec3 n) {
  float much = uKink.z * (0.45 + 0.55 * smoothstep(-0.2, -1.0, p.y) + 0.5 * smoothstep(-1.8, -3.4, p.z)) * smoothstep(4.0, 2.2, p.z);
  vec3 to = p, slope = vec3(0.0);
  const mat3 way = mat3(vec3(0.052, 0.045, 0.0), vec3(-0.032, 0.055, 0.02), vec3(0.036, -0.028, 0.026));
  const mat3 wave = mat3(vec3(2.1, 3.7, 2.9), vec3(-4.6, 1.9, 4.1), vec3(3.3, -5.9, 6.3));
  for (int i = 0; i < 3; i++) {
    float a = dot(wave[i], p) + float(i) * 1.7;
    // Sharper on one side than on the other, as bent metal is.
    to += way[i] * much * (sin(a) + 0.35 * sin(2.0 * a));
    slope += wave[i] * dot(way[i], n) * much * (cos(a) + 0.7 * cos(2.0 * a));
  }
  n = normalize(n - slope);
  return to;
}
// A tail boom that has buckled: what is behind the fold is turned about it, and the skin in the fold crumples.
vec3 kink(vec3 p, inout vec3 n) {
  if (uKink.z <= 0.0) return p;
  if (p.z <= uFold.y) return dent(p, n);
  float t = min((p.z - uFold.y) / (uFold.z - uFold.y), 1.0), in_ = 1.0 - abs(2.0 * t - 1.0);
  vec3 h = vec3(0.0, uFold.x, 0.5 * (uFold.y + uFold.z)), q = p - h;
  float round_ = atan(q.x, q.y);
  q.xy *= 1.0 - uKink.z * in_ * (0.12 + 0.16 * sin(round_ * 3.0 + p.z * 38.0) + 0.09 * sin(round_ * 5.0 - p.z * 71.0));
  vec2 a = uKink.xy * t, c = cos(a), s = sin(a);
  q.yz = vec2(q.y * c.x - q.z * s.x, q.y * s.x + q.z * c.x);
  n.yz = vec2(n.y * c.x - n.z * s.x, n.y * s.x + n.z * c.x);
  q.xz = vec2(q.x * c.y + q.z * s.y, q.z * c.y - q.x * s.y);
  n.xz = vec2(n.x * c.y + n.z * s.y, n.z * c.y - n.x * s.y);
  return h + q;
}
#endif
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
#ifdef SKIN
out vec3 vOwn;
#endif
#ifdef RANGE
uniform vec4 uRange; // comes in between the first two distances and goes between the other two
out float vFade;
#endif
void main() {
  #ifdef COUNTED
  vAge = uCounts[int(_during.x + 0.5)] - _during.y;
  if (!there()) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  #endif
  mat4 m = place();
  #ifdef RANGE
  float away = distance(m[3].xyz, uEye);
  vFade = min(smoothstep(uRange.x, uRange.y, away), 1.0 - smoothstep(uRange.z, uRange.w, away));
  if (vFade <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  #endif
  vec3 own = normal, at = fly(position, own);
  #ifdef SKIN
  vOwn = position;
  at = kink(at, own);
  #endif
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
#ifdef RANGE
uniform vec4 uRange;
#endif
void main() {
  #ifdef COUNTED
  if (!there()) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  #endif
  mat4 m = place();
  #ifdef RANGE
  // While one shape turns into another, both are drawn, but only one casts a shadow. Otherwise the simpler one, which is
  // a little smaller here and there, would lie in the shadow of the finer one.
  float away = distance(m[3].xyz, uEye);
  if (away < uRange.y || away >= uRange.z) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  #endif
  vec3 own = normal, at = fly(position, own);
  #ifdef SKIN
  at = kink(at, own);
  #endif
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
uniform vec4 uKink;
uniform vec3 uFold;
uniform vec3 uHearth; // the middle of the fire
in vec3 vOwn;
uniform vec4 uCoat[COATS]; // paint over the lower half, oldest first: its colour, and how much of it has worn off
uniform vec2 uReach[COATS]; // how far back it goes on the left and on the right, 0 to 1. 0 is none at all
#endif
uniform float uGlow;
#ifdef BONES
uniform vec4 uRoom; // for somebody indoors: the way to the window, and how much of the sky is in it
#endif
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

#ifdef SKIN
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The lower edge of the yellow stripe, at every sixteenth of the way from the nose to the tail, as far from the middle of
// the belly as assets/heron/heron.py has it on the skin.
const float STRIPE[17] = float[17](0.298, 0.274, 0.2495, 0.231, 0.225, 0.224, 0.223, 0.224, 0.224, 0.222, 0.226, 0.230,
  0.2427, 0.2446, 0.2476, 0.2446, 0.236);
// Somebody has gone over it with a wide brush, from the nose back, for as long as there was any in the pail. Towards the
// end the brush ran dry. Give it the place on the skin, and how much of a brush goes there at all.
vec3 coated(vec3 old, vec2 at, float on, inout float rough) {
  float strokes = 0.6 * texture(uNoise, at * vec2(0.22, 6.6)).a + 0.4 * texture(uNoise, at * vec2(0.53, 14.1) + vec2(0.4, 0.0)).a;
  float frays = 0.09 * (texture(uNoise, at * vec2(0.9, 3.1) + vec2(0.13, 0.0)).b - 0.5)
    + 0.05 * (texture(uNoise, at * vec2(0.35, 9.7) + vec2(0.7, 0.0)).a - 0.5);
  // Seams, rivets and shade stay. Mud comes back, and the bare metal under it.
  float bright = dot(old, LUMA), shade = pow(sat(bright / 0.0975), 0.7) * (0.9 + 0.2 * strokes);
  float worn = max(sat((old.r / max(old.g, 1e-4) - 1.0) / 0.4), smoothstep(0.16, 0.26, bright));
  vec3 c = old;
  float fresh = 0.0;
  for (int i = 0; i < COATS; i++) {
    float share = at.y < 0.5 ? uReach[i].y : uReach[i].x;
    if (share <= 0.0) continue;
    float end = share * 1.12 - 0.045 + frays, dry = smoothstep(end - 0.11, end, at.x);
    float thin = smoothstep(0.8 - 0.45 * dry, 1.02 - 0.25 * dry, strokes) * (0.35 + 0.5 * dry);
    float here = on * (1.0 - smoothstep(end - 0.006, end + 0.006, at.x)) * (1.0 - thin), off = uCoat[i].a * worn;
    c = mix(c, mix(uCoat[i].rgb * shade, old, off), here);
    fresh = mix(fresh, 1.0 - uCoat[i].a, here);
  }
  rough = mix(rough, 0.38 + 0.12 * strokes, 0.7 * fresh);
  return c;
}
// It goes on below the stripe, and around the heron and the letters.
float olive(vec3 old, vec2 at) {
  float up = min(at.y, 1.0 - at.y), x = sat(at.x) * 16.0;
  int i = min(int(x), 15);
  float on = 1.0 - smoothstep(-0.0025, 0.0025, up - mix(STRIPE[i], STRIPE[i + 1], x - float(i)) + 0.004);
  if (at.x > 0.165 && at.x < 0.52 && up > 0.15 && up < 0.222) {
    float around = dot(textureLod(uSkinColour, at, log2(float(textureSize(uSkinColour, 0).x) / 128.0)).rgb, LUMA);
    on *= 1.0 - max(smoothstep(0.13, 0.2, around), smoothstep(0.2, 0.3, dot(old, LUMA)));
  }
  return on;
}
// The fins and whatever else is of that olive go along with the skin beside them.
vec2 beside(vec3 p) {
  float x = p.z < 2.2 ? (p.z + 4.08) / 6.28 * 0.7 : 0.7 + (p.z - 2.2) / 6.3 * 0.3;
  return vec2(x, (p.x > 0.0 ? 0.12 : 0.62) + 0.1 * p.y);
}
#endif

void main() {
  #ifdef RANGE
  if (dither(gl_FragCoord.xy) > vFade) discard;
  #endif
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  int layer = int(vSurf.x * 255.0 + 0.5);
  // Where a part is far thinner than a pixel, what lies between its corners can overshoot by any amount.
  vec4 tint = clamp(vTint, 0.0, 1.5);
  #ifdef BONES
  if (uRoom.w < 1.0) {
    float to = dot(n, uRoom.xyz) * 0.5 + 0.5;
    tint.a *= uRoom.w * (0.16 + 0.84 * to * to);
  }
  #endif
  vec3 albedo;
  float rough;
  vec2 s;
  #ifdef SKIN
  if (layer >= ${SURFACES.length}) {
    vec3 q = texture(uSkinShape, vUv).rgb;
    albedo = texture(uSkinColour, vUv).rgb;
    rough = q.b;
    s = q.rg * 2.0 - 1.0;
    if (uReach[0] != vec2(0.0)) albedo = coated(albedo, vUv, olive(albedo, vUv), rough);
  } else
  #endif
  {
    layer = min(layer, ${SURFACES.length - 1});
    vec3 at = vec3(vUv / uSurfSize[layer], float(layer)), q = texture(uSurfShape, at).rgb;
    albedo = texture(uSurfColour, at).rgb * tint.rgb;
    rough = vRough + q.b - 0.5;
    s = q.rg * 2.0 - 1.0;
    #ifdef SKIN
    if (uReach[0] != vec2(0.0)) {
      float on = 1.0 - smoothstep(0.06, 0.14, distance(tint.rb / max(tint.g, 1e-4), vec2(0.885, 0.35)));
      if (on > 0.0) albedo = coated(albedo, beside(vOwn), on, rough);
    }
    #endif
  }
  float metal = vSurf.z;
  #ifdef SKIN
  if (uKink.z > 0.0) {
    // Folds have edges, and the paint has come off along them.
    float in_ = smoothstep(0.0, 0.05, vOwn.z - uFold.y) * smoothstep(0.0, 0.05, uFold.z - vOwn.z);
    vec3 flat_ = normalize(cross(dFdx(vP), dFdy(vP)));
    n = normalize(mix(n, dot(flat_, n) < 0.0 ? -flat_ : flat_, 0.9 * in_ * uKink.z));
    float bare = in_ * uKink.z * smoothstep(0.5, 0.62, texture(uNoise, vOwn.xz * vec2(1.7, 2.3) + vOwn.y).g);
    albedo = mix(albedo, vec3(0.42, 0.42, 0.40), bare);
    metal = mix(metal, 0.9, bare);
    float away = length((vOwn - uHearth) * vec3(0.8, 0.85, 0.5));
    float soot = uKink.w * smoothstep(1.9, 0.5, away + (texture(uNoise, vOwn.zy * 0.31 + vOwn.x * 0.23).g - 0.5) * 1.9);
    albedo = mix(albedo, vec3(0.012, 0.011, 0.010), soot);
    rough = mix(rough, 0.92, soot);
    metal *= 1.0 - soot;
  }
  #endif
  s *= 1.0 - smoothstep(60.0, 260.0, dist);
  n = bend(n, vUv, s);
  // Rain falls from above, and does not get far under a roof. What is dull soaks it up and turns dark, and on everything
  // else it stands in drops.
  vec2 rained = wetAt(vP.xz);
  float burst_ = 0.0;
  if (rained.x > 0.0) {
    float up = normalize(vN).y * (gl_FrontFacing ? 1.0 : -1.0);
    float w = rained.x * smoothstep(-0.55, 0.35, up) * smoothstep(0.2, 0.6, tint.a), soaks = (1.0 - metal) * smoothstep(0.35, 0.75, rough);
    albedo *= mix(1.0, mix(0.9, 0.52, soaks), w);
    rough = mix(rough, mix(0.09, 0.34, soaks), w * mix(0.9, 0.75, soaks));
    if (rained.y > 0.0 && dist < 45.0 && up > 0.75) {
      vec3 hits = pelt(vP.xz, rained.y) * (w * smoothstep(45.0, 22.0, dist));
      n = normalize(n + vec3(hits.x, 0.0, hits.y) * 0.4);
      burst_ = hits.z;
    }
  }
  // Shine flickers where the surface is finer than a pixel, so roughen it there.
  vec3 dn = fwidth(n);
  rough = sqrt(sqrt(clamp(pow(clamp(rough, 0.05, 1.0), 4.0) + min(dot(dn, dn) * 0.25, 0.18), 0.0, 1.0)));

  bool cloth = vSurf.w > 0.6 && vSurf.w < 0.9, flesh = abs(vSurf.w - 0.498) < 0.02;
  // Light gets into skin and comes out again, redder than it went in: creases glow instead of turning grey.
  if (flesh) albedo *= mix(vec3(1.0, 0.90, 0.85), vec3(1.0), tint.a);
  float sun = farLight(vP) * nearShadow(vP, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0));
  vec3 c = lit(Surface(albedo, rough, metal, n, tint.a, cloth ? 0.22 : 0.0, flesh ? 0.7 : 1.0), vP, v, sun);
  if (flesh) {
    // And the edge of the shade on it is soft and warm.
    const vec3 wraps = vec3(0.36, 0.17, 0.11);
    float nl = dot(n, uSun);
    vec3 eased = clamp((nl + wraps) / (2.0 * wraps), 0.0, 1.0);
    c += albedo * uSunLight * sun * max(wraps * eased * eased - sat(nl), 0.0) * step(nl, wraps);
  }
  if (burst_ > 0.0) c = mix(c, vec3(0.75) * (ambientAt(vec3(0.0, 1.0, 0.0)) + uSunLight * sun * 0.5 + lampsOn(vP, n, 0.5)), 0.6 * burst_);
  if (abs(vSurf.w - 0.333) < 0.02) c = c * 0.4 + tint.rgb * uGlow * 5.0;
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
  // That of a helicopter is tinted, a loose pane hardly, and one in a window is as good as not there: one sees what is
  // mirrored in both its sides.
  float clear = smoothstep(0.3, 1.0, vSurf.z);
  float nv = max(dot(n, v), 0.02), F = 0.045 + 0.955 * pow(1.0 - nv, 5.0);
  F = mix(F, 2.0 * F / (1.0 + F), clear);
  vec3 r = reflect(-v, n);
  vec4 cl = cloudsAt(r);
  float line = skylineAt(r.xz).x;
  vec3 sky = mix(roughSky(r, 0.15), skyAt(r) * (1.0 - cl.a) + cl.rgb, smoothstep(line - 0.02, line + 0.02, r.y));
  float sun = farLight(vP) * nearShadow(vP, n);
  vec3 h = normalize(v + uSun);
  float a2 = 0.0004, nh = sat(dot(n, h)), d = nh * nh * (a2 - 1.0) + 1.0;
  vec4 tint = clamp(vTint, 0.0, 1.5); // a pane seen from its edge is thinner than a pixel as well
  vec3 c = sky * F * mix(0.55, 1.0, tint.a) + min(uSunLight * sun * a2 / (d * d) * F * 0.25, vec3(26.0));
  float alpha = mix(mix(gl_FrontFacing ? 0.34 : 0.10, 0.02, clear), 1.0, F);
  c += tint.rgb * ambientAt(n) * alpha * 0.6;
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
  /** Number of bones. The geometry needs the attributes `_bone` and `_part`, and the uniforms a `uBones` array. */
  readonly bones?: number;
  readonly uniforms?: Uniforms;
  readonly side?: Side;
  /** For copies at many distances: they fade in between the first two of these distances, and out between the others. */
  readonly range?: Vector4;
  /** Four numbers that say which pieces are there, for a model with pieces that have `during` in solid.py. */
  readonly counts?: { readonly value: Vector4 };
}

/** A model ready to draw: move `root`, or any part by its name. */
export interface Built {
  readonly root: Group;
  readonly part: (name: string) => Object3D;
  /** The same for a part that not every model has. */
  readonly find: (name: string) => Object3D | undefined;
  /** The lamps that belong to it, by name. They go where it goes, and are off while it is hidden. */
  readonly lamps: ReadonlyMap<string, Lamp>;
}

/** What assets/blender/solid.py writes about a lamp. `home` is for one behind a window, see `uAwake`. */
interface LampNote {
  readonly colour: readonly [number, number, number];
  readonly reach: number;
  readonly glow: number;
  readonly flicker?: number;
  readonly lift?: number;
  readonly home?: number;
}

/** Draws everything people made: helicopters, tents, houses, crates. One material for all of them. */
export class Solids {
  /** Brightness of whatever shines by itself, for all solids made from here. A lamp left on by day still looks it. */
  readonly glow: { readonly value: number };
  readonly #stage: Stage;
  readonly #uniforms: Uniforms;
  /** For models without a flag. One that has a flag brings its own `uFlag`. */
  readonly #calm = { value: new Vector2(0, 0) };
  /** For machines that are still whole. One that can break brings its own. */
  readonly #whole = {
    uKink: { value: new Vector4() },
    uFold: { value: new Vector3() },
    uHearth: { value: new Vector3() },
  };
  /** For those that nobody has painted since they left the works. */
  readonly #bare = {
    uCoat: { value: Array.from({ length: COATS }, () => new Vector4()) },
    uReach: { value: Array.from({ length: COATS }, () => new Vector2()) },
  };

  constructor(stage: Stage, colour: Texture, shape: Texture) {
    this.#stage = stage;
    const { light } = stage.sky;
    this.glow = {
      get value() {
        return Math.max(0.15, light.lamps);
      },
    };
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
        ...(o.skin
          ? {
              ...this.#whole,
              ...this.#bare,
              uSkinColour: { value: o.skin.colour },
              uSkinShape: { value: o.skin.shape },
            }
          : {}),
        ...shown(o),
        ...o.uniforms,
      },
      defines: defines(o),
    });
  }

  /** For windows, and the rooms behind them. `awake` is the share of them with a light on, and may change. */
  panes(o: SolidOptions = {}, awake: { readonly value: number } = { value: 0 }): RawShaderMaterial {
    return this.#stage.material({
      name: 'panes',
      vertex: VERTEX,
      fragment: PANES,
      side: FrontSide,
      uniforms: { uGlow: this.glow, uFlag: this.#calm, uAwake: awake, ...shown(o), ...o.uniforms },
      defines: defines(o),
    });
  }

  glass(o: SolidOptions = {}): RawShaderMaterial {
    const m = this.#stage.material({
      name: 'glass',
      vertex: VERTEX,
      fragment: GLASS,
      side: DoubleSide,
      transparent: true,
      uniforms: { uFlag: this.#calm, ...(o.skin ? this.#whole : {}), ...shown(o), ...o.uniforms },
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
      uniforms: { uFlag: this.#calm, ...(o.skin ? this.#whole : {}), ...shown(o), ...o.uniforms },
    });
  }

  /**
   * Makes a drawable copy of a model, or of `only` some of its top parts. Copies share their shapes and textures. Parts
   * named in `quiet` cast no shadow. `awake` is the share of its windows with a light on, and may change.
   */
  build(
    model: GLTF,
    o: SolidOptions & {
      reach?: Reach;
      quiet?: readonly string[];
      only?: readonly string[];
      awake?: { readonly value: number };
    } = {},
  ): Built {
    const { awake } = o;
    const solid = this.material(o);
    const glass = this.glass(o);
    const panes = this.panes(o, awake);
    const shadow = this.shadow(o);
    const parts = new Map<string, Object3D>();
    const lamps = new Map<string, Lamp>();
    const copy = (from: Object3D): Object3D => {
      const see = from.name.endsWith('-glass');
      const to =
        from instanceof Mesh
          ? new Mesh(
              from.geometry as BufferGeometry,
              see ? glass : from.name.endsWith('-pane') ? panes : solid,
            )
          : new Object3D();
      to.name = from.name;
      to.position.copy(from.position);
      if (see) to.renderOrder = ORDER.panes;
      parts.set(from.name, to);
      const note = from.userData.lamp as LampNote | undefined;
      if (note) {
        const { colour, home, ...rest } = note;
        const lamp: Lamp = {
          ...{ ...rest, at: new Vector3(), on: to, colour: new Vector3(...colour), level: 1 },
          ...(home !== undefined && awake ? { when: () => awake.value > home } : {}),
        };
        lamps.set(from.name, lamp);
        this.#stage.lamps.add(lamp);
      }
      if (to instanceof Mesh && !see && !o.quiet?.includes(from.name))
        this.#stage.cast(new Mesh(to.geometry as BufferGeometry, shadow), to, o.reach);
      for (const c of from.children) to.add(copy(c));
      return to;
    };
    const root = new Group();
    for (const c of model.scene.children) if (o.only?.includes(c.name) !== false) root.add(copy(c));
    return {
      root,
      lamps,
      find: (name) => parts.get(name),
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
   * matrix makes it redder, greener or bluer than the model: 0 leaves it as it is, 0.1 is a tenth more. With a `range`,
   * which shadow maps it is drawn into follows from that. Flags among them fly as `uFlag` in `uniforms` says. What a thing
   * has of glass is a part of its own, see `Copies`.
   */
  many(
    model: GLTF,
    part: string,
    count: number,
    {
      range,
      reach = range && mapsFor(range),
      uniforms,
    }: { readonly reach?: Reach; readonly range?: Vector4; readonly uniforms?: Uniforms },
  ): InstancedMesh {
    const from = model.scene.getObjectByName(part);
    if (!(from instanceof Mesh)) throw new Error(`The model has no shape called "${part}".`);
    const geometry = from.geometry as BufferGeometry;
    const o: SolidOptions = { instanced: true, ...(range && { range }), ...(uniforms && { uniforms }) };
    const see = part.endsWith('-glass');
    const mesh = new InstancedMesh(geometry, see ? this.glass(o) : this.material(o), count);
    mesh.frustumCulled = false;
    if (see) {
      mesh.renderOrder = ORDER.panes;
      return mesh;
    }
    const twin = new InstancedMesh(geometry, this.shadow(o), 0);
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

/**
 * Distances for one of the shapes of a thing that gets simpler further away: all there before the finer one starts to go,
 * and going between `ends` of the way and the whole of it.
 */
export const shapeRange = (from: number, to: number, ends = 0.93): Vector4 =>
  new Vector4(from > 0 ? from * 0.86 : -2, from > 0 ? from * 0.93 : -1, to * ends, to);

/** Whatever is as close as this to the eye may be in the closest shadow map, or in the middle one. See shadows.ts. */
const CLOSEST = 34;
const MIDDLE = 130;
const mapsFor = ({ y }: Vector4): Reach => ({ near: y < CLOSEST, mid: y < MIDDLE, far: true });

const shown = (o: SolidOptions): Uniforms => ({
  ...(o.range ? { uRange: { value: o.range } } : {}),
  ...(o.counts ? { uCounts: o.counts } : {}),
});

const defines = (o: SolidOptions): Record<string, string | number> => ({
  ...(o.skin ? { SKIN: 1, COATS } : {}),
  ...(o.instanced ? { INSTANCED: 1 } : {}),
  ...(o.bones ? { BONES: o.bones } : {}),
  ...(o.range ? { RANGE: 1 } : {}),
  ...(o.counts ? { COUNTED: 1 } : {}),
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

/** What was made in mould.ts, the way a model from Blender comes out of its file. */
export const geometryOf = (from: Shape): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(from.position, 3));
  g.setAttribute('normal', new BufferAttribute(from.normal, 3));
  g.setAttribute('uv', new BufferAttribute(from.uv, 2));
  g.setAttribute('color', new BufferAttribute(from.color, 4));
  g.setAttribute('_surf', new BufferAttribute(from.surf, 4));
  g.setIndex(new BufferAttribute(from.index, 1));
  return g;
};
