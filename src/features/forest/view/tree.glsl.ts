/** Shared by every way of drawing a tree. */
const LEAVES = /* glsl */ `
mat2 turnBy(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
// Kinds as in src/world/scatter.ts: two spruces, larch, birch, poplar, a dead tree, hazel and thorn.
bool turns(float kind) { return (kind > 1.5 && kind < 4.5) || kind > 5.5; }
float through(float kind) { return turns(kind) ? 0.85 : kind > 4.5 ? 0.0 : 0.4; }
// Leaves scatter light all through the crown, so they are lit more softly than solid things.
vec3 leafLight(vec3 albedo, vec3 n, vec3 v, float ao, float sun, float through) {
  float nl = dot(n, uSun);
  float front = sat(nl * 0.72 + 0.28);
  float back = (0.22 + 0.9 * pow(sat(dot(-v, uSun)), 4.0)) * sat(0.62 - nl * 0.5);
  vec3 c = albedo * uSunLight * sun * (front * mix(0.55, 1.0, ao) + back * through * vec3(1.1, 1.05, 0.6));
  c += albedo * ambientAt(n) * ao * 1.05;
  c += 0.035 * roughSky(reflect(-v, n), 0.6) * ao * sat(1.0 + n.y);
  return c;
}
`;

/** Trees as models. MID is defined for the simpler one. */
export const TREE_VERTEX = /* glsl */ `
${LEAVES}
in vec3 position, normal;
in vec2 uv;
in vec4 color;
in vec4 aPlace, aLook;
uniform vec2 uRange;
out vec3 vP, vN;
out vec2 vUv;
out vec3 vTone;
out float vFade, vSun;
void main() {
  float s = aPlace.w;
  mat2 r = turnBy(aLook.x);
  vec3 p = position * s;
  p.xz = r * p.xz;
  vec3 world = aPlace.xyz + p;
  float tall = p.y / 18.0, bend = color.g;
  vec2 push = breezeAt(aPlace.xz, aLook.z + color.b) * (tall * tall * 3.5 + bend * 1.6) + washAt(world) * (bend * 1.5 + tall * 0.7);
  world.xz += push;
  world.y -= length(push) * 0.35 * bend;
  vP = world;
  vN = vec3(0.0);
  vN.xz = r * normal.xz; vN.y = normal.y;
  vUv = uv;
  float t = aLook.z * 0.65 + color.b * 0.35;
  vTone = vec3(color.r, t, aLook.y);
  float d = distance(aPlace.xyz, uEye);
  // The next simpler tree is all there before this one starts to go, so you never see through either.
  vFade = min(smoothstep(uRange.y, uRange.y * 0.93, d), uRange.x > 1.0 ? smoothstep(uRange.x * 0.86, uRange.x * 0.93, d) : 1.0);
  vSun = farLight(aPlace.xyz + vec3(0.0, 6.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const TONE = /* glsl */ `
// Every tree a little different: dark or pale, green or turning.
vec3 toned(vec3 c, float t, float kind) {
  // Whatever sheds its leaves stands at some stage between green and gold.
  float turned = fract(t * 7.31);
  if (turns(kind)) c = mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.72, 0.92, 0.30), 0.85 * smoothstep(0.75, 0.15, turned));
  return c * mix(0.7, 1.25, t) * mix(vec3(0.94, 1.03, 0.98), vec3(1.05, 0.98, 0.92), turned);
}
`;

export const TREE_FRAGMENT = /* glsl */ `
${LEAVES + TONE}
uniform sampler2D uSheetColour, uSheetShape;
in vec3 vP, vN;
in vec2 vUv;
in vec3 vTone;
in float vFade, vSun;
void main() {
  if (dither(gl_FragCoord.xy) > vFade) discard;
  vec3 shape = texture(uSheetShape, vUv).rgb;
  // Up close a twig is there or it is not. Where twigs are finer than a pixel, some of what is behind them shows.
  float lod = textureQueryLodish(vUv);
  float a = (shape.b * (1.0 + lod * 0.1) - 0.42) / max(fwidth(shape.b), 0.02) + 0.5;
  a = mix(a, shape.b * 1.35, smoothstep(1.2, 3.6, lod));
  a = sat(a) * (1.0 - inTheWay(vP));
  #ifdef SAMPLES
    if (a < 0.02) discard;
  #else
    if (a < dither(gl_FragCoord.yx + 31.0)) discard;
  #endif
  vec3 c = toned(texture(uSheetColour, vUv).rgb, vTone.y, vTone.z);
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist;
  bool wood = vUv.x > 0.75;
  vec3 n = normalize(vN);
  vec2 t = shape.rg * 2.0 - 1.0;
  vec3 side = normalize(cross(abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
  n = normalize(n + (side * t.x + cross(n, side) * t.y) * (wood ? 1.1 : 0.7));
  float sun = vSun * nearShadow(vP, n * 0.3);
  vec3 L = wood ? lit(Surface(c, 0.9, 0.0, n, vTone.x, 0.0, 0.5), vP, v, sun) : leafLight(c, n, v, vTone.x, sun, through(vTone.z));
  o = finish(L, dist);
  o.a = a;
}
`.replace(
  'textureQueryLodish(vUv)',
  'clamp(0.5 * log2(max(dot(dFdx(vUv), dFdx(vUv)), dot(dFdy(vUv), dFdy(vUv))) * 4194304.0), 0.0, 6.0)',
);

/** One picture of a tree, taken from about where the eye is. */
const PICTURE = /* glsl */ `
#define VIEWS 8.0
in vec2 corner;
in vec4 aPlace, aLook;
uniform vec2 uSize[8];
vec3 inTree(vec3 d) { d.xz = d.xz * turnBy(aLook.x); return d; }
vec3 inWorld(vec3 d) { d.xz = turnBy(aLook.x) * d.xz; return d; }
vec3 picture(vec3 toEye, out vec3 uv, out vec2 which) {
  vec3 d = inTree(toEye);
  d.y = max(d.y, 0.02);
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 cell = clamp(floor((vec2(d.x - d.z, d.x + d.z) * 0.5 + 0.5) * VIEWS), 0.0, VIEWS - 1.0);
  vec2 q = (cell + 0.5) / VIEWS * 2.0 - 1.0;
  vec3 f = vec3(q.x + q.y, 0.0, q.y - q.x) * 0.5;
  f.y = 1.0 - abs(f.x) - abs(f.z);
  f = normalize(f);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, right);
  int kind = int(aLook.y + 0.5);
  which = cell;
  uv = vec3((cell + vec2(corner.x * 0.5 + 0.5, 0.5 - corner.y * 0.5)) / VIEWS, aLook.y);
  vec3 at = right * corner.x + up * corner.y;
  return aPlace.xyz + (vec3(0.0, uSize[kind].y, 0.0) + inWorld(at) * uSize[kind].x * 0.5) * aPlace.w;
}
`;

export const FAR_VERTEX = /* glsl */ `
${LEAVES + PICTURE}
uniform float uNear[8];
uniform vec2 uThin;
out vec3 vUv;
flat out vec2 vCell;
flat out vec3 vLook;
flat out vec3 vToEye;
out vec4 vAir;
flat out float vSun;
out float vFade, vUp;
void main() {
  float d = distance(aPlace.xyz, uEye), near = uNear[int(aLook.y + 0.5)];
  vFade = smoothstep(near * 0.86, near * 0.93, d);
  if (vFade <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  vec3 mid = aPlace.xyz + vec3(0.0, uSize[int(aLook.y + 0.5)].y * aPlace.w, 0.0);
  vToEye = normalize(uEye - mid);
  vec3 p = picture(vToEye, vUv, vCell);
  // Distant ground is drawn coarsely and sits lower on the ridges. Trees sink with it.
  float sink = smoothstep(1500.0, 5000.0, d) * 7.0;
  mid.y -= sink; p.y -= sink;
  // Where only some of the trees are drawn, those that are stand in for their neighbours.
  p = mix(mid, p, uThin.y);
  vLook = aLook.xyz;
  vUp = corner.y;
  vSun = farLight(mid);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vAir = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, d);
}
`;

export const FAR_FRAGMENT = /* glsl */ `
#define VIEWS 8.0
${LEAVES + TONE}
uniform sampler2DArray uFarColour, uFarShape;
in vec3 vUv;
flat in vec2 vCell;
flat in vec3 vLook;
flat in vec3 vToEye;
in vec4 vAir;
flat in float vSun;
in float vFade, vUp;
void main() {
  if (dither(gl_FragCoord.xy) > vFade) discard;
  // In small copies of the sheet the pictures are few pixels apart, and the foot of one tree would show as a dash above the
  // tip of the next. Staying half a pixel inside keeps them apart.
  float wide = float(textureSize(uFarShape, 0).x);
  vec2 dx = dFdx(vUv.xy), dy = dFdy(vUv.xy);
  float inset = 0.5 * exp2(clamp(ceil(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * wide * wide)), 0.0, 4.0)) / wide;
  vec3 uv = vec3(clamp(vUv.xy, vCell / VIEWS + inset, (vCell + 1.0) / VIEWS - inset), vUv.z);
  vec3 shape = texture(uFarShape, uv).rgb;
  float a = (shape.b - 0.3) / max(fwidth(shape.b), 0.12) + 0.5;
  if (a < 0.03) discard;
  vec3 c = toned(texture(uFarColour, uv).rgb, vLook.z, vLook.y);
  vec3 n = octDir(shape.rg);
  n.xz = turnBy(vLook.x) * n.xz;
  // Pictures are flat and cannot shade themselves: darken the low, inner part instead.
  float ao = mix(0.42, 1.0, smoothstep(-0.85, 0.55, vUp));
  float self = mix(0.5, 1.0, smoothstep(-0.9, 0.2, vUp + n.y * 0.4));
  vec3 L = leafLight(c, n, vToEye, ao, vSun * self, through(vLook.y));
  o = vec4(min(L, vec3(60.0)) * vAir.a + vAir.rgb, sat(a));
}
`;

/** The same pictures turned to face the sun: a perfect outline for a shadow, for two triangles. */
export const SHADE_VERTEX = /* glsl */ `
mat2 turnBy(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
${PICTURE}
out vec3 vUv;
void main() {
  vec2 cell;
  gl_Position = projectionMatrix * viewMatrix * vec4(picture(uSun, vUv, cell), 1.0);
}
`;
export const SHADE_FRAGMENT = /* glsl */ `
uniform sampler2DArray uFarShape;
in vec3 vUv;
void main() { if (textureLod(uFarShape, vUv, 1.0).b < 0.34) discard; }
`;
