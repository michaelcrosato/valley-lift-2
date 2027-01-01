import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  RepeatWrapping,
  RGFormat,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import { quat, smoothstep, vec3 } from '#kernel/index.ts';
import { midstream, RIVER_LINE, SLOWS } from '#world/river.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Afloat, LOADS, Slung } from '#features/hook/api.ts';
import { between, Body } from '#features/physics/api.ts';
import { defineView } from '#view/feature.ts';
import { ORDER } from '#view/order.ts';
import { Pass } from '#view/pass.ts';

/** Columns across the river. */
const ACROSS = 9;
/** How far past its bank the sheet of water reaches. The ground cuts it off at the real shore. */
const SPILL = 16;

const VERTEX = /* glsl */ `
in vec3 position;
in vec4 aFlow;
out vec3 vP;
out vec4 vFlow;
void main() {
  vP = position;
  vFlow = aFlow;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uRipple;
uniform sampler2D uTops; // how high the land is with what grows on it, here and at the highest close by
uniform vec4 uFell;  // where something fell in, seconds ago, how hard
uniform vec3 uLies;  // where something lies in the stream, and how much froth it makes
uniform mat4 uBoat;  // from the world to the axes of a boat, with its keel at 0
uniform vec4 uInside; // half as wide as it is inside, half as long, how high its boards are, and its sides. All 0: no boat
in vec3 vP;
in vec4 vFlow;   // along the river, across it (-1 to 1), speed, half its width

vec2 ripples(vec2 p, vec2 flow, float speed) {
  // Two copies carried downstream, each fading out before it has stretched too far.
  float t = uTime * 0.32 * (0.6 + speed * 0.4), a = fract(t), b = fract(t + 0.5);
  vec2 d = flow * speed * 3.1;
  vec2 r = vec2(0.0);
  #define LAYER(f, k) { vec2 q = p - d * (f - 0.5); r += (texture(uRipple, q / 5.3 + k).rg * 0.65 + texture(uRipple, q.yx / 1.9 + k * 1.7).rg * 0.5 + texture(uRipple, q / 19.0 + k).rg * 0.6) * (1.0 - abs(1.0 - 2.0 * f)); }
  LAYER(a, 0.0)
  LAYER(b, 0.37)
  return r;
}

void main() {
  float ground = landHeight(vP.xz), depth = vP.y - ground;
  if (depth < -0.02) discard;
  if (uInside.w > 0.0) {
    // There is no river in a boat, as long as it does not come in over its sides. Its ends lean out.
    vec3 q = (uBoat * vec4(vP, 1.0)).xyz;
    float up = q.y - uInside.z;
    if (q.y > 0.0 && q.y < uInside.w && abs(q.x) < uInside.x && abs(q.z) < uInside.y + up * (up < 0.0 ? 3.5 : 1.3)) discard;
  }
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist;
  // vFlow.y tells the shader which way is downstream, from how it changes across the screen.
  vec2 gx = vec2(dFdx(vFlow.x), dFdy(vFlow.x));
  vec2 px = dFdx(vP.xz), py = dFdy(vP.xz);
  float det = px.x * py.y - px.y * py.x;
  vec2 flow = abs(det) > 1e-9 ? normalize(vec2(gx.x * py.y - gx.y * px.y, gx.y * px.x - gx.x * py.x) / det + 1e-6) : vec2(-1.0, 0.0);
  float speed = vFlow.z * (1.0 - ${SLOWS.toFixed(2)} * min(vFlow.y * vFlow.y, 1.0));

  float rough = smoothstep(1.2, 3.4, speed);
  vec2 wave = ripples(vP.xz, flow, speed) * mix(0.16, 0.42, rough) * mix(1.0, 0.45, smoothstep(40.0, 600.0, dist));
  vec2 w = washAt(vP);
  float blast = length(w);
  wave += w * (0.35 + 0.65 * texture(uRipple, vP.xz / 1.3 - w * uTime * 0.6).r) + texture(uRipple, vP.xz / 0.8 + uTime * 0.4).rg * blast * 0.8;
  // Something fell in here. Rings run outward, and froth spreads, breaks up and goes off with the current.
  float froth = 0.0;
  if (uFell.w > 0.01) {
    vec2 from = vP.xz - uFell.xy;
    float age = uFell.z, run = length(from) - 1.0 - 2.7 * age;
    wave += normalize(from + 1e-4) * sin(run * 2.3) * exp(-run * run / (5.0 + 5.0 * age)) * exp(-age / 2.6) * 0.75 * uFell.w;
    float far = length(from - flow * speed * age * 0.5), reach = (1.8 + 3.0 * sqrt(min(age, 5.0))) * (0.45 + 0.55 * uFell.w);
    froth = uFell.w * exp(-age / 4.0) * smoothstep(reach + 1.6, reach - 1.4, far) * (0.62 + 0.38 * smoothstep(reach - 3.5, reach, far));
  }
  if (uLies.z > 0.01) {
    // More of it behind, where the current is broken.
    vec2 from = vP.xz - uLies.xy;
    float along = dot(from, flow), aside = dot(from, vec2(-flow.y, flow.x));
    froth = max(froth, uLies.z * smoothstep(6.5, 2.2, length(vec2(along * (along > 0.0 ? 0.42 : 1.0), aside))));
  }
  wave += texture(uRipple, vP.xz / 0.7 + uTime * 0.5).rg * froth * 0.7;
  // Rain breaks up the surface. From close by every ring can be seen, from further away it turns dull.
  vec2 rained = wetAt(vP.xz);
  float rain = rained.y;
  if (rain > 0.0) {
    wave += texture(uRipple, vP.xz / 0.55 - uTime * 0.9).rg * rain * 0.5;
    if (dist < 50.0) wave += pelt(vP.xz * 0.6, rain).xy * smoothstep(50.0, 25.0, dist);
  }
  vec3 n = normalize(vec3(-wave.x, 1.0, -wave.y));

  float nv = max(dot(n, v), 0.02);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) * mix(1.0, 0.75, rough);

  // What the water mirrors: march over the land until the ray meets a bank, a wood or the sky. Waves too small to see
  // each mirror something a little higher or lower, so the edge of the land is soft, and softer further away.
  vec3 r = reflect(-v, normalize(vec3(-wave.x * 0.6, 1.0, -wave.y * 0.6)));
  r.y = abs(r.y) + 0.012;
  r = normalize(r);
  vec3 sky = skyAt(r);
  vec4 cl = cloudsAt(r);
  vec3 mirror = sky * (1.0 - cl.a) + cl.rgb;
  // Whoever is in the rain sees nothing but rain in the water.
  if (rain > 0.0) mirror = mix(mirror, 0.8 * (uAmbient[0] + uAmbient[1] + uAmbient[4] + uAmbient[5]) * 0.25, 0.85 * smoothstep(0.0, 0.5, rain));
  #if STEPS > 0
  float t = 5.0 + 2.0 * dither(gl_FragCoord.xy), before = 0.0, soft = mix(0.012, 0.075, smoothstep(20.0, 420.0, dist));
  // How steeply the land sticks up over the ray, at most, and where it does. The strides get longer and longer, and each
  // sees the average of what it passes over. Seeing single spots, some would miss a strip of wood and others hit it.
  float over = -1.0, m = 0.0, level = log2(t * (GROW - 1.0) / LAND_SIZE * float(textureSize(uTops, 0).x));
  for (int i = 0; i < STEPS && over < soft; i++) {
    vec3 q = vP + r * t;
    if (q.y > 520.0) break;
    vec2 tops = textureLod(uTops, landUv(q.xz), level).rg;
    float up = (mix(tops.x, tops.y, sat(level)) - q.y) / t;
    if (up > over) {
      if (over < 0.0) m = up > 0.0 ? 0.5 * (before + t) : t;
      over = up;
    }
    before = t;
    t *= GROW;
    level += log2(GROW);
  }
  if (over > -soft) {
    vec3 q = vP + r * m;
    vec2 s = landSlope(q.xz);
    float wood = textureLod(uMasks, landUv(q.xz), 1.0).r;
    vec3 bn = normalize(vec3(-s.x, 1.0, -s.y));
    vec3 bank = mix(vec3(0.17, 0.145, 0.07), mix(vec3(0.022, 0.032, 0.014), vec3(0.16, 0.1, 0.02), smoothstep(0.55, 0.85, textureLod(uNoise, q.xz / 43.0, 0.0).g)), smoothstep(0.2, 0.6, wood));
    bank = mix(bank, vec3(0.16, 0.15, 0.13), smoothstep(0.75, 1.0, length(s)));
    vec3 L = bank * (uSunLight * sat(dot(bn, uSun) * 0.8 + 0.1) * farLight(q + vec3(0, 6, 0)) + ambientAt(bn) * 0.8);
    mirror = mix(mirror, mix(L, sky, 1.0 - exp(-m / 9000.0)), smoothstep(-soft, soft, over));
  }
  #endif

  float sun = farLight(vP) * nearShadow(vP + vec3(0.0, 0.1, 0.0), vec3(0.0, 1.0, 0.0));
  vec3 h = normalize(v + uSun);
  float a2 = pow(mix(0.10, 0.26, rough) + blast * 0.12 + rain * 0.2, 4.0), nh = sat(dot(n, h)), dd = nh * nh * (a2 - 1.0) + 1.0;
  float glint = min(a2 / (PI * dd * dd), 900.0) * 0.25 / max(sat(dot(n, uSun)) * nv, 0.08) * (0.02 + 0.98 * pow(1.0 - sat(dot(v, h)), 5.0));
  vec3 L = mirror * F + min(uSunLight * PI * glint * sat(dot(n, uSun)) * sun, vec3(30.0));

  // Snow melt: clear at the edge, green where it is deep.
  float path = depth / max(nv, 0.25);
  float clear = exp(-path * 0.85);
  // Lamps lie on it as long, broken streaks, and shine into it.
  vec3 lamps = vec3(0.0);
  if (uLamps > 0) for (int i = 0; i < LAMPS; i++) {
    if (i >= uLamps) break;
    vec3 way, light = lampAt(i, vP, way);
    if (light.r + light.g <= 0.0) continue;
    vec3 q = normalize(v + way);
    float qn = sat(dot(n, q)), qd = qn * qn * (a2 - 1.0) + 1.0;
    lamps += light * sat(way.y);
    L += light * min(a2 / (qd * qd * 4.0), 60.0) * (0.02 + 0.98 * pow(1.0 - sat(dot(v, q)), 5.0));
  }
  // Rain washes earth into it. It turns grey and dull, and stays so until the land has dried.
  vec3 deep = mix(vec3(0.020, 0.072, 0.062), vec3(0.049, 0.060, 0.046), 0.75 * smoothstep(0.1, 0.8, rained.x));
  vec3 body = deep * (uSunLight * sun * 1.5 * max(uSun.y, 0.0) + ambientAt(vec3(0, 1, 0)) + lamps);
  L += body * (1.0 - clear) * (1.0 - F);
  float alpha = 1.0 - clear * (1.0 - F);

  // White water runs in streaks with the current. Most of it is in the rapids, with some along stony edges and under
  // the rotor. Patches, streaks and froth are all of different lengths and bent, so no part of it repeats in view.
  vec2 bend = texture(uNoise, vP.xz / 140.0).rg - 0.5;
  vec2 run = vec2(vFlow.x - uTime * 2.7, vFlow.y * vFlow.w) + bend * vec2(34.0, 8.0);
  float rapid = rough * smoothstep(0.48, 0.66, textureLod(uNoise, vec2(vFlow.x / 310.0, 0.37), 0.0).g);
  float shore = (1.0 - smoothstep(0.0, 0.45, depth)) * smoothstep(0.6, 2.2, speed);
  float f1 = texture(uNoise, run / vec2(97.0, 23.0)).g, f2 = texture(uNoise, run / vec2(26.0, 12.1) + 0.7).b;
  float streak = f1 * 0.38 + texture(uNoise, run / vec2(41.0, 9.7) + 0.4).g * 0.3 + f2 * 0.2 + texture(uNoise, vP.xz / 9.0 - flow * uTime * 0.16).a * 0.12;
  float line = mix(0.98, 0.40, sat(0.2 * rough + 0.55 * rapid + 0.42 * shore));
  float foam = smoothstep(line - 0.03, line + 0.2, streak) * (0.55 + 0.45 * f2);
  foam = max(foam, smoothstep(0.5, 1.1, blast * (0.6 + 0.8 * f2)) * 0.6);
  if (froth > 0.0) {
    float lace = texture(uNoise, run / vec2(7.3, 5.1)).g * 0.55 + texture(uNoise, run / vec2(2.7, 1.9) + 0.3).b * 0.45;
    foam = max(foam, smoothstep(0.8 - 0.7 * froth, 1.08 - 0.7 * froth, lace) * (0.6 + 0.4 * froth));
  }
  vec3 white = vec3(0.72) * (uSunLight * sun * (0.3 + 0.7 * sat(dot(n, uSun))) + ambientAt(vec3(0, 1, 0)) + lamps);
  L = mix(L, white, foam * 0.8);
  alpha = max(alpha, foam * 0.8);

  float edge = smoothstep(-0.02, 0.10, depth);
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, dist);
  alpha *= edge;
  o = vec4((min(L, vec3(40.0)) * air.a + air.rgb * alpha / max(edge, 1e-3)) * edge, alpha);
}
`;

/** How thick the side of a boat is, metres. */
const SKIN = 0.06;
/** So fast through the water, m/s, a boat begins to throw it up in front of it, and so fast there is nothing but froth. */
const BOW = { starts: 1.1, most: 6 } as const;

/** How much of a ring is left. The shader fades it the same way. */
const left = (fell: Vector4): number => fell.w * Math.exp(-fell.z / 4);

export default defineView({
  id: 'river',
  order: 30,
  create(ctx) {
    const { stage } = ctx;
    const { renderer, quality } = stage;
    const fell = new Vector4(0, 0, 0, 0);
    const lies = new Vector3();
    const boat = new Matrix4();
    const inside = new Vector4();
    const [hull, turned] = [vec3(), quat()];
    const [at3, q3, one] = [new Vector3(), new Quaternion(), new Vector3(1, 1, 1)];
    const ripple = new WebGLRenderTarget(256, 256, {
      type: HalfFloatType,
      format: RGFormat,
      depthBuffer: false,
      generateMipmaps: true,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      anisotropy: quality.anisotropy,
    });
    const pass = new Pass(
      'ripples',
      `uniform sampler2D uNoise; out vec4 o;
      float h(vec2 q) { vec4 n = textureLod(uNoise, q, 0.0); return n.g * 0.8 + n.b * 0.45 + n.r * 0.5; }
      void main() { float e = 1.0 / 256.0; o = vec4(vec2(h(vUv + vec2(e, 0.0)) - h(vUv - vec2(e, 0.0)), h(vUv + vec2(0.0, e)) - h(vUv - vec2(0.0, e))) * 7.0, 0.0, 1.0); }`,
      stage.uniforms,
    );
    pass.draw(renderer, ripple);
    pass.dispose();

    const at: number[] = [];
    const flow: number[] = [];
    const index: number[] = [];
    RIVER_LINE.forEach((p, i) => {
      const speed = midstream(p.half);
      for (let k = 0; k < ACROSS; k++) {
        const c = (k / (ACROSS - 1)) * 2 - 1;
        const w = c * (p.half + SPILL);
        at.push(p.x - p.dz * w, p.level, p.z + p.dx * w);
        flow.push(p.s, c * ((p.half + SPILL) / p.half), speed, p.half);
        if (i > 0 && k > 0) {
          const b = i * ACROSS + k;
          index.push(b - ACROSS - 1, b - ACROSS, b - 1, b - 1, b - ACROSS, b);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 4));
    g.setIndex(index);
    const material = stage.material({
      name: 'river',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      uniforms: {
        uRipple: { value: ripple.texture },
        uFell: { value: fell },
        uLies: { value: lies },
        uBoat: { value: boat },
        uInside: { value: inside },
      },
      defines: {
        STEPS: quality.waterSteps,
        GROW: (quality.waterSteps > 0 ? (900 / 6) ** (1 / quality.waterSteps) : 2).toFixed(4),
      },
    });
    material.blending = CustomBlending;
    material.blendEquation = AddEquation;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    material.side = 2;
    const mesh = new Mesh(g, material);
    mesh.renderOrder = ORDER.water;
    stage.scene.add(mesh);
    return {
      frame: ({ dt, alpha, world }) => {
        fell.z += dt;
        if (left(fell) < 0.01) fell.w = 0;
        lies.z = 0;
        for (const [, craft, { p }] of world.query(Craft, Body)) {
          if (!craft.wrecked) continue;
          const level = world.use(Ground).water(p.x, p.z);
          if (level === undefined) continue;
          // Air comes out of it for a while. After that the current breaks on whatever sticks out.
          const much =
            (0.36 + 0.46 * smoothstep(10, 3, craft.since)) * smoothstep(2.6, 1, Math.abs(p.y - level));
          if (much > lies.z) lies.set(p.x, p.z, much);
        }
        inside.w = 0;
        for (const [, { deep, ahead, aside }, { kind }, body] of world.query(Afloat, Slung, Body)) {
          const shape = world.define(LOADS, kind).hull;
          if (!shape || deep <= 0) continue;
          between(body, alpha, hull, turned);
          boat.compose(at3.copy(hull), q3.copy(turned), one).invert();
          inside.set(shape.wide / 2 - SKIN, shape.long / 2 - SKIN, shape.deck, shape.sides - SKIN / 2);
          // What she pushes in front of her, wherever that is.
          const fast = Math.hypot(ahead, aside);
          const much = 0.8 * smoothstep(BOW.starts, BOW.most, fast);
          if (much <= lies.z) continue;
          const front = at3
            .set(aside, 0, -ahead)
            .multiplyScalar((shape.long * 0.45) / fast)
            .applyQuaternion(q3);
          lies.set(hull.x + front.x, hull.z + front.z, much);
        }
      },
      event: (e) => {
        if (e.type !== 'flight:impact') return;
        const { world } = ctx.sim;
        const at = world.get(e.data.craft, Body)?.p;
        if (!at || world.use(Ground).water(at.x, at.z) === undefined) return;
        const hard = smoothstep(0.5, 11, e.data.speed);
        if (hard > left(fell)) fell.set(at.x, at.z, 0, hard);
      },
      reset: () => {
        fell.w = 0;
        lies.z = 0;
      },
    };
  },
});
