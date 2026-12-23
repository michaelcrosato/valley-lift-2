import {
  BufferAttribute,
  DoubleSide,
  InstancedBufferGeometry,
  Mesh,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { PLACES } from '#features/places/api.ts';
import { defineView } from '#view/feature.ts';
import { GROUND_GLSL } from '#view/glsl/ground.ts';

/** The field of grass is cut into this many squares a side, so squares behind the camera cost nothing. */
const CUTS = 5;

interface Kind {
  readonly name: string;
  readonly reach: number;
  readonly step: number;
  /** Distance at which this kind starts, so a finer one can fill the middle. */
  readonly from: number;
  readonly blades: number;
  readonly segments: number;
  /** Stalks of the wild flower the nearest settlement is named after. */
  readonly flower?: boolean;
}

/** A tuft: blades in a loose circle. Each corner knows its blade, its height up the blade and its side. */
const tuft = (k: Kind): InstancedBufferGeometry => {
  const at: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < k.blades; b++) {
    const first = at.length / 4;
    for (let s = 0; s <= k.segments; s++) {
      const t = s / k.segments;
      if (s === k.segments) at.push(b, t, 0, k.blades);
      else at.push(b, t, -1, k.blades, b, t, 1, k.blades);
    }
    for (let s = 0; s < k.segments; s++) {
      const a = first + s * 2;
      if (s === k.segments - 1) index.push(a, a + 1, a + 2);
      else index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('aBlade', new BufferAttribute(new Float32Array(at), 4));
  g.setIndex(index);
  return g;
};

const VERTEX = /* glsl */ `
${GROUND_GLSL}
in vec4 aBlade;
uniform vec4 uSquare;   // first cell x and z, cells a side, metres a cell
uniform vec2 uBand;
uniform vec2 uSite;     // the middle of the nearest settlement
uniform vec4 uFlower;   // nearest and furthest it grows, how tall, size of a petal
uniform vec3 uFlowerLow, uFlowerHigh;
out vec3 vColour;
void main() {
  ivec2 c = ivec2(uSquare.xy) + ivec2(gl_InstanceID % int(uSquare.z), gl_InstanceID / int(uSquare.z));
  vec3 r = hash32(vec2(c) + 0.5), r2 = hash32(vec2(c) * 1.37 + 91.3);
  vec2 xz = (vec2(c) + r.xy) * uSquare.w;
  vec3 root = vec3(xz.x, landHeight(xz), xz.y);
  float d = distance(root, uEye);
  gl_Position = vec4(0.0, 0.0, 2.0, 0.0);
  vColour = vec3(0.0);
  float band = smoothstep(uBand.y, uBand.y * 0.78, d) * (uBand.x > 0.0 ? smoothstep(uBand.x * 0.8, uBand.x, d) : 1.0);
  if (band < 0.02) return;

  vec2 slope = landSlope(xz);
  Ground g = groundAt(root, slope, 0.0);
  float w[9] = g.w;
  float tall = w[MEADOW] * 0.30 + w[DRY] * 0.46 + w[FIELD] * 0.17 + w[FOREST] * 0.12 + w[SCREE] * 0.06;
  float patchy = texture(uNoise, xz / 11.0).g, wide = texture(uNoise, xz / 47.0 + 0.2).r;
  // Up here it stands as high as the picture of the pasture says it does from the air.
  float open_ = pasture(g);
  Sward sw = swardAt(xz, vec2(0.3, 0.0), vec2(0.0, 0.3));
  tall *= g.tall * mix(0.45 + 1.1 * patchy * wide + 0.35 * wide, 0.42 + 1.5 * sw.height * sw.height + 0.4 * wide, open_);
  tall *= g.kept > 1.1 ? 0.0 : 1.0 - 0.72 * min(g.kept, 1.0);
  tall *= smoothstep(0.75, 0.35, length(slope));
  float above = root.y - riverLevel(xz);
  if (tall < 0.05 || above < 0.3) return;

  float blade = aBlade.x, t = aBlade.y, side = aBlade.z;
  float a = blade * 2.39996 + r.z * 6.283, spread = sqrt(blade / aBlade.w);
  vec3 q = hash32(vec2(blade * 7.7, r.z * 51.0));
  #ifdef FLOWER
    // A stem, and petals in a spiral around its upper half. Grows in drifts around the settlement.
    float home = distance(xz, uSite);
    float drift = smoothstep(0.6, 0.78, texture(uNoise, xz / 23.0 + 0.61).g) * smoothstep(uFlower.y, uFlower.y * 0.32, home) * smoothstep(uFlower.x * 0.76, uFlower.x * 1.3, home);
    drift *= (w[MEADOW] + w[DRY] * 0.7) * smoothstep(0.5, 0.1, g.kept);
    if (r2.x > drift) return;
    float h = uFlower.z * mix(0.73, 1.27, r2.y);
    bool stem = blade < 1.0;
    float up = stem ? t : 0.42 + 0.58 * (blade / aBlade.w);
    vec2 push = breezeAt(xz, r.z) * 0.8 + washAt(root + vec3(0.0, 0.4, 0.0)) * 0.8;
    vec3 p = root + vec3(0.0, h * up, 0.0);
    p.xz += (vec2(r2.z, r.x) - 0.5) * 0.3 * up * up + push * up * up;
    float size = stem ? 0.0 : uFlower.w * (1.35 - 0.8 * blade / aBlade.w);
    vec3 dir = vec3(cos(a), 0.25, sin(a)), across = vec3(-sin(a), 0.3 * (q.x - 0.5), cos(a));
    if (stem) p.xz += vec2(-sin(a), cos(a)) * side * 0.004 * (1.0 - t * 0.5);
    else p += dir * size * (0.3 + 1.6 * t) + across * side * size * 0.9;
    vec3 colour = stem ? vec3(0.06, 0.09, 0.03) : mix(uFlowerLow, uFlowerHigh, q.y * 0.6 + 0.4 * t);
    vec3 n = normalize(dir + vec3(0.0, 0.6, 0.0));
    float ao = 0.8, through = 0.7;
  #else
    float h = tall * (0.55 + 0.9 * q.x) * mix(1.0, 0.72, smoothstep(0.3, 1.0, spread));
    float width = mix(0.0075, 0.0125, q.y) * WIDE * (0.6 + tall);
    vec2 out2 = vec2(cos(a), sin(a));
    vec2 lean = out2 * (0.18 + 0.5 * q.z) * h;
    vec2 push = breezeAt(xz, r.z + q.x * 0.3) * h * 2.4 + washAt(root + vec3(0.0, 0.2, 0.0)) * h * 2.3;
    float bend = t * t;
    vec2 off = (lean + push) * bend;
    float drop = 1.0 - 0.45 * min(dot(lean + push, lean + push) / max(h * h, 1e-4), 1.6) * t;
    vec3 p = root + vec3(out2.x * spread * uSquare.w * 0.62, 0.0, out2.y * spread * uSquare.w * 0.62);
    p.y = landHeight(p.xz) - 0.02;
    vec2 across = normalize(vec2(-sin(a + q.y), cos(a + q.y)));
    // Blades seen edge on would vanish and flicker, so they never get thinner than about a pixel.
    float least = d * 0.00085;
    p += vec3(off.x + across.x * side * max(width, least) * (1.0 - t * 0.6), h * t * max(drop, 0.12), off.y + across.y * side * max(width, least) * (1.0 - t * 0.6));
    vec3 tone = groundTone(g) * groundPatch(xz) * mix(vec3(1.0), sw.colour, open_ * 0.8);
    vec3 straw = vec3(0.42, 0.33, 0.165), fresh = vec3(0.115, 0.15, 0.045);
    float dryness = sat(w[DRY] * 0.75 + w[FIELD] * 0.8 + 0.25 * patchy + (q.x - 0.5) * 0.5);
    vec3 colour = mix(tone, mix(fresh, straw, dryness), 0.5 * (1.0 - g.paint.a)) * mix(0.62, 1.24, t) * (0.8 + 0.4 * r2.y);
    vec3 n = normalize(vec3(out2.x * 0.55, 1.0, out2.y * 0.55));
    float ao = mix(0.35, 1.0, t), through = 0.75;
  #endif
  p = mix(root, p, vec3(band, band, band));

  float dist = distance(p, uEye);
  vec3 v = (uEye - p) / dist;
  float sun = farLight(p) * nearShadow(p, vec3(0.0, 1.0, 0.0));
  float nl = sat(dot(n, uSun) * 0.75 + 0.25);
  float back = 0.35 + 1.5 * pow(sat(dot(-v, uSun)), 4.0);
  vec3 L = colour * (uSunLight * sun * (nl * mix(0.5, 1.0, ao) + back * through * 0.34 * ao) + ambientAt(n) * ao * mix(0.4, 1.0, g.tint.r));
  L += uSunLight * sun * 0.05 * pow(sat(dot(reflect(-uSun, n), v)), 8.0) * t;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 air = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, dist);
  vColour = min(L, vec3(40.0)) * air.a + air.rgb;
}
`;

export default defineView({
  id: 'grass',
  order: 40,
  create({ stage, sim }) {
    const { grassReach: reach, grassStep: step } = stage.quality;
    if (reach === 0) return {};
    const kinds: Kind[] = [
      { name: 'grass', reach: reach * 0.42, step, from: 0, blades: 9, segments: 3 },
      { name: 'grass beyond', reach, step: step * 1.75, from: reach * 0.36, blades: 7, segments: 1 },
      { name: 'flowers', reach: reach * 1.1, step: 0.62, from: 0, blades: 15, segments: 2, flower: true },
    ];
    const sites = [...sim.world.content(PLACES).values()].map((p) => p.site);
    const site = { value: new Vector2() };
    const flower = { value: new Vector4() };
    const low = { value: new Vector3() };
    const high = { value: new Vector3() };
    const squares = kinds.flatMap((k) => {
      const geometry = tuft(k);
      const cells = Math.ceil((k.reach * 2) / k.step / CUTS);
      geometry.instanceCount = cells * cells;
      return Array.from({ length: CUTS * CUTS }, (_, i) => {
        const square = new Vector4(0, 0, cells, k.step);
        const material = stage.material({
          name: k.name,
          vertex: VERTEX,
          fragment: 'in vec3 vColour; void main() { o = vec4(vColour, 1.0); }',
          side: DoubleSide,
          uniforms: {
            uSquare: { value: square },
            uBand: { value: new Vector2(k.from, k.reach) },
            uSite: site,
            uFlower: flower,
            uFlowerLow: low,
            uFlowerHigh: high,
          },
          defines: { WIDE: k.segments === 1 ? '1.9' : '1.0', ...(k.flower ? { FLOWER: 1 } : {}) },
        });
        const g = geometry.clone();
        g.instanceCount = geometry.instanceCount;
        g.boundingSphere = new Sphere(new Vector3(), cells * k.step * 0.75 + 2);
        const mesh = new Mesh(g, material);
        mesh.renderOrder = 40;
        stage.scene.add(mesh);
        return {
          mesh,
          square,
          i: (i % CUTS) - (CUTS - 1) / 2,
          j: Math.floor(i / CUTS) - (CUTS - 1) / 2,
          cells,
          k,
        };
      });
    });
    return {
      frame() {
        const eye = stage.camera.position;
        const ground = stage.land.terrain.height(eye.x, eye.z);
        // Settlements are far apart and grass is only drawn close by, so one at a time is enough.
        let near = Infinity;
        for (const s of sites) {
          const d = Math.hypot(s.x - eye.x, s.z - eye.z);
          if (d >= near) continue;
          near = d;
          site.value.set(s.x, s.z);
          const f = s.flower;
          flower.value.set(f?.from ?? 1, f?.to ?? 0, f?.tall ?? 0, f?.petal ?? 0);
          if (f) {
            low.value.fromArray(f.low);
            high.value.fromArray(f.high);
          }
        }
        for (const s of squares) {
          const side = s.cells * s.k.step;
          // Squares step along with the camera a whole square at a time, so tufts stay where they grow.
          const x = Math.round(eye.x / side) + s.i;
          const z = Math.round(eye.z / side) + s.j;
          s.square.x = Math.round((x - 0.5) * s.cells);
          s.square.y = Math.round((z - 0.5) * s.cells);
          s.mesh.geometry.boundingSphere!.center.set(x * side, ground, z * side);
          s.mesh.visible = eye.y - ground < s.k.reach;
        }
      },
    };
  },
});
