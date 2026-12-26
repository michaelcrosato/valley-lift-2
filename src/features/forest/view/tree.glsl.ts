/** Shared by every way of drawing a tree. */
const LEAVES = /* glsl */ `
mat2 turnBy(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
// Kinds as in src/world/scatter.ts: two spruces, larch, birch, poplar, a dead tree, hazel and thorn.
bool turns(float kind) { return (kind > 1.5 && kind < 4.5) || kind > 5.5; }
float through(float kind) { return turns(kind) ? 0.85 : kind > 4.5 ? 0.0 : 0.4; }
// Leaves scatter light all through the crown, so they are lit more softly than solid things. How strongly light comes
// through them depends only on where the eye is: brightest looking toward the sun.
float backlight(vec3 v, float through) { return (0.22 + 0.9 * pow(sat(dot(-v, uSun)), 4.0)) * through; }
// What sees little of the sky is lit by what other leaves let through and throw back: less blue, more green.
vec3 leafLight(vec3 n, float ao, vec3 sun, float back) {
  float nl = dot(n, uSun);
  float front = sat(nl * 0.72 + 0.28);
  vec3 deep = mix(vec3(1.12, 1.16, 0.66), vec3(1.0), smoothstep(0.1, 0.8, ao));
  return sun * (front + back * sat(0.62 - nl * 0.5) * vec3(1.1, 1.05, 0.6)) + ambientAt(n) * deep * (ao + 0.1 * (1.0 - ao)) * 1.05;
}
// Every tree throws its shadow with a picture that stands in the middle of it and faces the sun. Whoever asks whether a leaf
// of it is in shade has to ask from in front of that picture, or half the tree would be dark behind a straight edge. What
// it takes from itself is known already.
vec3 before(vec3 p, vec4 mid) { return p + uSun * max(0.0, dot(mid.xyz - p, uSun) + mid.w); }
// A little of the sky in every leaf, for one pale enough to show all of it.
vec3 sheen(vec3 n, vec3 v) { return 0.035 * roughSky(reflect(-v, n), 0.6) * sat(1.0 + n.y); }
// Every tree a little different: dark or pale, green or turning. Whatever sheds its leaves stands at some stage between
// green and gold, and some of its branches are ahead of others. From far away it has the colour of a middling branch.
// The first three numbers are a tint, the last is how far it has turned.
vec4 toneOf(float t, float kind, float branch) {
  float turned = fract(t * 7.31), here = turned + (branch - 0.5) * 0.55;
  return vec4(mix(vec3(0.94, 1.03, 0.98), vec3(1.05, 0.98, 0.92), turned), turns(kind) ? 0.85 * smoothstep(0.75, 0.15, here) : 0.0);
}
float paleness(float t, float branch) { return mix(0.7, 1.25, t + (branch - 0.5) * 0.4); }
// Only leaves turn. Bark has the same colour all year, and is greyer than any leaf.
vec3 toned(vec3 c, vec4 tone) {
  float most = max(c.r, max(c.g, c.b)), least = min(c.r, min(c.g, c.b));
  float leaf = smoothstep(0.66, 0.74, 1.0 - least / max(most, 1e-4));
  return mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.56, 0.76, 0.22), tone.a * leaf) * tone.rgb;
}
`;

/**
 * Trees as models. CORNERS is defined for all but the closest: from some way off, light and air worked out at the corners of
 * a twig look the same as worked out for every pixel, and cost a fifth.
 */
export const TREE_VERTEX = /* glsl */ `
${LEAVES}
in vec3 position, normal;
in vec2 uv;
in vec4 color, aSun;
in vec4 aPlace, aLook;
uniform vec2 uRange;
// For each kind: how big its pictures are, how high their middle is, and from how far away they stand in for the model.
uniform vec3 uKind[8];
out vec2 vUv;
flat out float vFade;
flat out vec4 vTone;
#ifdef CORNERS
  // Taken from inside the triangle. At the middle of a pixel it only touches, a thin trunk would be darker than black.
  centroid out vec4 vLight, vAir;
#else
  flat out float vKind, vSun;
  flat out vec4 vMid;
  out vec3 vP, vN, vAo;
#endif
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
  vec3 n = vec3(0.0, normal.y, 0.0);
  n.xz = r * normal.xz;
  vUv = uv;
  float d = distance(aPlace.xyz, uEye);
  // The next simpler tree is all there before this one starts to go, so you never see through either.
  vFade = min(smoothstep(uRange.y, uRange.y * 0.93, d), uRange.x > 1.0 ? smoothstep(uRange.x * 0.86, uRange.x * 0.93, d) : 1.0);
  float sun = farLight(aPlace.xyz + vec3(0.0, 6.0, 0.0));
  // How much of the sun gets through the crown to this leaf. Worked out when the tree was made, wherever the sun stands.
  vec3 own = uSun;
  own.xz = own.xz * r;
  float self = sat(aSun.x + dot(aSun.yzw * 2.0 - 1.0, own));
  // The middle of the picture that throws its shadow, and how far that picture leans.
  vec3 kind = uKind[int(aLook.y + 0.5)] * s;
  vec4 mid = vec4(aPlace.xyz + vec3(0.0, kind.y, 0.0), kind.x * 0.09);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  vTone = toneOf(aLook.z, aLook.y, color.b);
  vTone.rgb *= 1.0 - 0.26 * wetAt(aPlace.xz).x;
  #ifdef CORNERS
    float dist = distance(world, uEye);
    vec3 v = (uEye - world) / dist;
    bool wood = uv.x > 0.75;
    vec3 light = leafLight(n, color.r, uSunLight * sun * self * shadeAt(before(world, mid), 1), backlight(v, wood ? 0.0 : through(aLook.y)));
    light += lampsOn(world, n, wood ? 0.0 : 0.7) * mix(0.5, 1.0, color.r);
    vLight = vec4(light * paleness(aLook.z, color.b), 1.0 - inTheWay(world));
    vAir = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, dist);
    vAir.rgb += sheen(n, v) * color.r * vAir.a;
  #else
    vKind = aLook.y;
    vSun = sun;
    vAo = vec3(color.r, paleness(aLook.z, color.b), self);
    vMid = mid;
    vP = world;
    vN = n;
  #endif
}
`;

export const TREE_FRAGMENT = /* glsl */ `
${LEAVES}
uniform sampler2D uSheetColour, uSheetShape;
in vec2 vUv;
flat in float vFade;
flat in vec4 vTone;
#ifdef CORNERS
  centroid in vec4 vLight, vAir;
#else
  flat in float vKind, vSun;
  flat in vec4 vMid;
  in vec3 vP, vN;
  in vec3 vAo; // and how pale this branch is, and how much of the sun gets to it
#endif
void main() {
  #ifdef SAMPLES
    // It goes a quarter of a pixel at a time.
    float there = min(floor(vFade * float(SAMPLES) + dither(gl_FragCoord.xy)) / float(SAMPLES), 1.0);
  #else
    float there = step(dither(gl_FragCoord.xy), vFade);
  #endif
  if (there <= 0.0) discard;
  vec3 shape = texture(uSheetShape, vUv).rgb;
  // Up close a twig is there or it is not. Where twigs are finer than a pixel, some of what is behind them shows.
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  float lod = clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * 4194304.0), 0.0, 6.0);
  float a = (shape.b * (1.0 + lod * 0.1) - 0.42) / max(fwidth(shape.b), 0.02) + 0.5;
  a = mix(a, shape.b * 1.35, smoothstep(1.2, 3.6, lod));
  // A card seen edge-on would be a line with leaves on it. How far it is turned away shows in how the picture is squeezed.
  bool wood = vUv.x > 0.75;
  if (!wood) a *= smoothstep(0.06, 0.26, abs(dx.x * dy.y - dx.y * dy.x) / max(max(dot(dx, dx), dot(dy, dy)), 1e-12));
  #ifdef CORNERS
    a = sat(a) * vLight.a * there;
  #else
    a = sat(a) * (1.0 - inTheWay(vP)) * there;
  #endif
  #ifdef SAMPLES
    if (a < 0.02) discard;
  #else
    if (a < dither(gl_FragCoord.yx + 31.0)) discard;
  #endif
  vec3 c = toned(texture(uSheetColour, vUv).rgb, vTone);
  #ifdef CORNERS
    // Where a twig is far thinner than a pixel, what lies between its corners can overshoot by any amount.
    o = vec4(clamp(c * vLight.rgb, 0.0, 4.0) * sat(vAir.a) + clamp(vAir.rgb, 0.0, 4.0), a);
  #else
    c *= vAo.y;
    float dist = distance(vP, uEye);
    vec3 v = (uEye - vP) / dist;
    vec3 n = normalize(vN);
    vec2 t = shape.rg * 2.0 - 1.0;
    vec3 side = normalize(cross(abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
    n = normalize(n + (side * t.x + cross(n, side) * t.y) * (wood ? 1.1 : 0.7));
    float sun = vSun * vAo.z * nearShadow(before(vP, vMid), n * 0.3);
    vec3 L;
    if (wood) L = lit(Surface(c, 0.9, 0.0, n, vAo.x, 0.0, 0.5), vP, v, sun);
    else L = c * (leafLight(n, vAo.x, uSunLight * sun, backlight(v, through(vKind))) + lampsOn(vP, n, 0.7) * mix(0.5, 1.0, vAo.x)) + sheen(n, v) * vAo.x;
    o = finish(L, dist);
    o.a = a;
  #endif
}
`;

/**
 * One picture of a tree, taken from about where the eye is. Only the part with a tree in it is drawn: outline.bin says
 * where that is. `spare` is how much to leave around it, as a share of the picture, because small copies of a picture
 * spread a little.
 */
const PICTURE = /* glsl */ `
#define VIEWS 8.0
in vec2 corner;
in vec4 aPlace, aLook;
// For each kind: how big its pictures are, how high their middle is, and from how far away they stand in for the model.
uniform vec3 uKind[8];
uniform sampler2D uOutline;
vec3 picture(vec3 toEye, vec3 kind, float spare, out vec2 cell, out vec2 at) {
  mat2 turn = turnBy(aLook.x);
  vec3 d = toEye;
  d.xz = d.xz * turn;
  d.y = max(d.y, 0.02);
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  cell = clamp(floor((vec2(d.x - d.z, d.x + d.z) * 0.5 + 0.5) * VIEWS), 0.0, VIEWS - 1.0);
  vec2 q = (cell + 0.5) / VIEWS * 2.0 - 1.0;
  vec3 f = vec3(q.x + q.y, 0.0, q.y - q.x) * 0.5;
  f.y = 1.0 - abs(f.x) - abs(f.z);
  f = normalize(f);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, right);
  ivec2 row = ivec2(int(cell.x) + int(cell.y) * int(VIEWS), int(aLook.y + 0.5) * 2);
  vec4 sides = texelFetch(uOutline, row, 0);
  vec2 ends = texelFetch(uOutline, row + ivec2(0, 1), 0).rg;
  sides.xy = corner.y < 0.0 ? sides.xy : sides.zw;
  at = (vec2(corner.x < 0.0 ? sides.x : sides.y, corner.y < 0.0 ? ends.x : ends.y) + corner * spare) * 2.0 - 1.0;
  vec3 p = right * at.x + up * at.y;
  p.xz = turn * p.xz;
  return aPlace.xyz + (vec3(0.0, kind.y, 0.0) + p * kind.x * 0.5) * aPlace.w;
}
// A spot in that picture on the sheet with all 64.
vec2 onSheet(vec2 cell, vec2 at) { return (cell + vec2(at.x, -at.y) * 0.5 + 0.5) / VIEWS; }
`;

/** Trees as pictures. Light and air are worked out once a tree. */
export const FAR_VERTEX = /* glsl */ `
${LEAVES + PICTURE}
uniform sampler2DArray uFarShape;
uniform vec2 uThin;
out vec2 vUv;
out float vUp;
flat out vec4 vBox, vTone, vAir;
// Light of lamps, and how far away it is.
flat out vec4 vLamp;
// The way its pictures are turned, how strongly light comes through, which kind. Then the sun on it, and how much is there.
flat out vec4 vTurn, vSun;
void main() {
  int which = int(aLook.y + 0.5);
  vec3 kind = uKind[which];
  float d = distance(aPlace.xyz, uEye);
  vSun.a = smoothstep(kind.z * 0.86, kind.z * 0.93, d);
  if (vSun.a <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  vec3 mid = aPlace.xyz + vec3(0.0, kind.y * aPlace.w, 0.0);
  vec3 toEye = normalize(uEye - mid);
  // A pixel as a share of the picture, and a point of the picture as a share of it.
  float pixel = 2.0 * d / (projectionMatrix[1][1] * uScreen.y * kind.x * aPlace.w * uThin.y);
  float point = VIEWS / float(textureSize(uFarShape, 0).x);
  vec2 cell, at;
  vec3 p = picture(toEye, kind, 0.75 * max(pixel, point), cell, at);
  float sink = landHeight(aPlace.xz) - landDrawn(aPlace.xz, d);
  mid.y -= sink; p.y -= sink;
  // Where only some of the trees are drawn, those that are stand in for their neighbours.
  p = mix(mid, p, uThin.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vUv = onSheet(cell, at);
  vUp = at.y;
  // In small copies of the sheet the pictures are few points apart, and the foot of one tree would show as a dash above
  // the tip of the next. Staying half a point inside keeps them apart.
  float inset = 0.5 * exp2(clamp(ceil(log2(pixel / point) + 0.1), 0.0, 4.0)) * point / VIEWS;
  vBox = vec4(cell / VIEWS + inset, (cell + 1.0) / VIEWS - inset);
  vTone = toneOf(aLook.z, aLook.y, 0.5);
  vTone.rgb *= paleness(aLook.z, 0.5) * (1.0 - 0.26 * wetAt(aPlace.xz).x);
  vTurn = vec4(sin(aLook.x), cos(aLook.x), backlight(toEye, through(aLook.y)), aLook.y);
  vSun.rgb = uSunLight * farLight(mid);
  vLamp = vec4(lampsOn(mid, toEye, 0.7) * 0.7, d);
  vec4 middle = projectionMatrix * viewMatrix * vec4(mid, 1.0);
  vec2 there = middle.xy / max(middle.w, 1.0) * 0.5 + 0.5;
  vec4 veil = uVeils > 0 ? textureLod(uVeil, there, 0.0) : vec4(0.0);
  float left = pastVeil(veil, d);
  vAir = uVeils > 0 ? hazeBefore(there, d, veil, left) : hazeBetween(there, d);
  vAir.rgb += sheen(normalize(vec3(toEye.x, 0.5, toEye.z)), toEye) * 0.75 * vAir.a * left;
}
`;

export const FAR_FRAGMENT = /* glsl */ `
${LEAVES}
uniform sampler2DArray uFarColour, uFarShape;
in vec2 vUv;
in float vUp;
flat in vec4 vBox, vTone, vAir, vLamp;
flat in vec4 vTurn, vSun;
void main() {
  if (vSun.a < 1.0 && dither(gl_FragCoord.xy) > vSun.a) discard;
  vec3 uv = vec3(clamp(vUv, vBox.xy, vBox.zw), vTurn.w);
  vec3 shape = texture(uFarShape, uv).rgb;
  #ifdef SAMPLES
    // Twigs and the gaps between them are finer than a point of the picture. As much of what is behind shows as in truth.
    // Far off, where each tree stands for several, it hides more.
    float a = shape.b * mix(1.25, 2.1, smoothstep(400.0, 1200.0, vLamp.a)) - 0.06;
    if (a < 0.03) discard;
  #else
    float a = 1.0;
    if (shape.b < 0.36) discard;
  #endif
  vec3 c = toned(texture(uFarColour, uv).rgb, vTone);
  vec3 n = octDir(shape.rg);
  n.xz = vec2(n.x * vTurn.y + n.z * vTurn.x, n.z * vTurn.y - n.x * vTurn.x);
  // The picture is darker where leaves see little of the sky. What stands around the tree darkens its lower part as well.
  float ao = mix(0.5, 1.0, smoothstep(-0.85, 0.45, vUp));
  // How much sun gets through the crown to the leaves one sees, by the way they face: the mean of what the models know for
  // each of their leaves (light.py).
  float self = 0.84 + 0.44 * dot(n, uSun);
  vec3 L = min(c * (leafLight(n, ao, vSun.rgb * self * mix(0.6, 1.0, ao), vTurn.z) + vLamp.rgb * ao), vec3(60.0));
  // Fog may hide its foot and not its top.
  if (uVeils > 0) {
    vec2 here = gl_FragCoord.xy / uScreen;
    L = mix(textureLod(uVeilLight, here, 0.0).rgb, L, pastVeil(textureLod(uVeil, here, 0.0), vLamp.a));
  }
  o = vec4(L * vAir.a + vAir.rgb, sat(a));
}
`;

/** The same pictures turned to face the sun: a perfect outline for a shadow, for two triangles. */
export const SHADE_VERTEX = /* glsl */ `
mat2 turnBy(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
${PICTURE}
out vec3 vUv;
void main() {
  vec2 cell, at;
  gl_Position = projectionMatrix * viewMatrix * vec4(picture(uSun, uKind[int(aLook.y + 0.5)], 0.01, cell, at), 1.0);
  vUv = vec3(onSheet(cell, at), aLook.y);
}
`;
export const SHADE_FRAGMENT = /* glsl */ `
uniform sampler2DArray uFarShape;
in vec3 vUv;
void main() { if (textureLod(uFarShape, vUv, 1.0).b < 0.34) discard; }
`;
