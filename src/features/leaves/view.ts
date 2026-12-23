import {
  BufferAttribute,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector2,
  Vector3,
} from 'three';
import { clamp, damp, hash2, lerp, smoothstep, vec3 } from '#kernel/index.ts';
import { TREES } from '#world/terrain.ts';
import { Ground } from '#features/ground/api.ts';
import { flowAt, Weather, windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import type { Quality } from '#view/quality.ts';

/**
 * It is autumn, and there is always something in the air: leaves and larch needles near woods and between rocks, down and
 * gossamer in the open. They drift on the wind the helicopter flies in, so they show where it blows, and they rush past
 * a camera that is quick, so they show how fast it goes.
 */
const HOW_MANY: Record<Quality['id'], number> = { low: 0, medium: 5000, high: 8000, ultra: 12000 };
/** Metres of air around the camera that they are kept in. Whatever leaves it on one side comes in on the other. */
const BOX = [42, 26, 42] as const;
/** Some are quicker than others. How fast each kind goes with the wind, and how fast it sinks, m/s. */
const PACES = [
  { with: 0.78, sinks: 0.55 },
  { with: 1, sinks: 0.9 },
  { with: 1.16, sinks: 0.3 },
] as const;
/** What moves past is drawn as long as the way it goes while the film is exposed, or at least for this long, seconds. */
const QUICK = 1 / 250;

const VERTEX = /* glsl */ `
in vec3 position;   // which end of it, and which side
in vec4 aSpot;      // where it is in the box, and its luck
in vec4 aOwn;       // which pace, how fast it tumbles, how big it is, 1 for down and 0 for a leaf
uniform vec3 uBox;
uniform vec3 uCentre;
uniform vec3 uShift[3];
uniform vec3 uSlide;  // how far the air goes past the camera while a picture is taken
uniform vec2 uLeaves; // how many there are at the ground, 0 to 1, and how high they fly
uniform float uDown;  // how much down there is
out vec2 vAt;
flat out vec4 vColour;
void main() {
  vec3 p = uCentre + (fract(aSpot.xyz + uShift[int(aOwn.x + 0.5)]) - 0.5) * uBox;
  float luck = aSpot.w, down = aOwn.w, high = p.y - landHeight(p.xz);
  // A gust picks up more of them.
  float gust = sin(dot(p.xz - uEye.xz, uWind.xy) * GUSTS * 2.2 + uGust * 2.0) * 0.5 + 0.5;
  float some = mix(uLeaves.x * (0.45 + 0.9 * gust * gust) * exp(-high / (uLeaves.y * (0.5 + luck))), uDown, down);
  float t = uTime * aOwn.y + luck * 60.0;
  p += vec3(sin(t * 0.7), 0.5 * sin(t * 1.3 + 1.0), cos(t * 0.6 + 2.0)) * mix(0.4, 0.15, down);
  vec2 blast = washAt(p);
  p.xz += blast * 2.4;
  p.y += length(blast) * 1.3;
  vec3 to = uEye - p;
  float dist = length(to);
  to /= dist;
  float seen = smoothstep(uBox.x * 0.52, uBox.x * 0.44, dist) * smoothstep(1.5, 4.5, dist);
  if (high < 0.03 || fract(luck * 91.7) > some || seen < 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }

  // It tumbles about two axes at once, so it never shows the same face twice in a row.
  float a = t * 2.3, b = t * 1.7 + 4.0 * luck;
  vec3 along = vec3(sin(a) * cos(b), sin(b), cos(a) * cos(b)), face = normalize(cross(along, vec3(cos(a), 0.3 * sin(b), -sin(a))));
  vec3 slide = uSlide * (dot(uSlide, along) < 0.0 ? -1.0 : 1.0);
  // Far ones are drawn larger than leaves are, or nobody would see them.
  float size = aOwn.z * mix(0.5, 1.0, smoothstep(3.0, 14.0, dist)), way = length(uSlide);
  vec3 half_ = along * size + slide * 0.5;
  float pixel = 2.0 * dist / (projectionMatrix[1][1] * uScreen.y);
  float turned = abs(dot(face, to));
  float thick = size * mix(0.18 + 0.42 * turned, 0.5, down);
  // Never thinner than most of a pixel. What it lacks in width it gives in strength.
  float wide = max(thick, 0.62 * pixel);
  float alpha = min(1.0, thick / wide) * pow(size / (size + way * 0.5), 0.7) * seen;
  float longer = max(1.0, pixel * 0.7 / max(length(half_), 1e-4));
  vec3 q = p + half_ * position.x * longer + normalize(cross(half_, to) + vec3(1e-5)) * position.y * wide;

  float sun = farLight(p) * nearShadow(p, uSun);
  vec3 leaf = mix(mix(vec3(0.86, 0.55, 0.06), vec3(0.66, 0.27, 0.04), fract(luck * 13.0)), vec3(0.45, 0.48, 0.10), step(0.86, fract(luck * 29.0)));
  vec3 albedo = mix(leaf, vec3(0.78, 0.76, 0.70), down);
  // Thin enough for the sun to shine through, so the ones between you and it are the brightest.
  float through = pow(max(dot(-to, uSun), 0.0), 5.0);
  float lit = abs(dot(face, uSun)) * 0.8 + 0.35 + through * mix(1.6, 5.0, down);
  vec3 c = albedo * (uSunLight * sun * lit * 0.9 + ambientAt(vec3(0.0, 1.0, 0.0)) * 0.8 + ambientAt(vec3(0.0, -1.0, 0.0)) * 0.6 + lampsOn(p, to, 1.0));
  vAt = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
  vec4 air = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, dist);
  vColour = vec4(c * air.a + air.rgb, alpha * mix(1.0, 0.55, down));
}
`;

const FRAGMENT = /* glsl */ `
in vec2 vAt;
flat in vec4 vColour;
void main() {
  // Pointed at both ends, with a rib down the middle.
  float side = abs(vAt.y) / max(1.0 - vAt.x * vAt.x, 1e-3);
  float alpha = vColour.a * smoothstep(1.0, 0.6, side);
  if (alpha < 0.004) discard;
  o = vec4(vColour.rgb * alpha * mix(0.8, 1.06, smoothstep(0.0, 0.3, side)), alpha);
}
`;

export default defineView({
  id: 'leaves',
  order: 95,
  create(ctx) {
    const { stage } = ctx;
    const many = HOW_MANY[stage.quality.id];
    if (many === 0) return {};
    const g = new InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const spot = new Float32Array(many * 4);
    const own = new Float32Array(many * 4);
    for (let i = 0; i < many; i++) {
      const r = (k: number): number => hash2(i, k, 671);
      const down = i % 7 === 0;
      spot.set([r(0), r(1), r(2), r(3)], i * 4);
      own.set(
        [
          i % 3,
          lerp(0.7, 1.7, r(4)),
          down ? lerp(0.009, 0.016, r(5)) : lerp(0.04, 0.095, r(5) ** 1.5),
          down ? 1 : 0,
        ],
        i * 4,
      );
    }
    g.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4));
    g.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
    g.instanceCount = many;
    const centre = new Vector3();
    const slide = new Vector3();
    const leaves = new Vector2();
    const shift = PACES.map(() => new Vector3());
    const downs = { value: 0 };
    const material = stage.material({
      name: 'leaves',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      side: 2,
      uniforms: {
        uBox: { value: new Vector3(...BOX) },
        uCentre: { value: centre },
        uShift: { value: shift },
        uSlide: { value: slide },
        uLeaves: { value: leaves },
        uDown: downs,
      },
    });
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false;
    // In front of everything see-through, because they are close to the eye.
    mesh.renderOrder = 11;
    stage.scene.add(mesh);

    /** How far the air has carried each kind. */
    const gone = PACES.map(() => ({ x: 0, y: 0, z: 0 }));
    const was = new Vector3();
    const wind = vec3();
    const air = vec3();
    let fresh = true;
    return {
      reset() {
        fresh = true;
      },
      frame({ dt, world }) {
        const eye = stage.camera.position;
        const ground = world.use(Ground);
        const s = world.state(Weather);
        windAt(air, world, eye);
        const soon = fresh ? 1e3 : 2.5;
        for (const k of ['x', 'y', 'z'] as const) wind[k] = damp(wind[k], air[k], soon, fresh ? 1 : dt);

        const high = eye.y - ground.top(eye.x, eye.z);
        const { closed } = flowAt(s, ground, eye);
        const t = ground.terrain;
        const woods = clamp(t.wooded(eye.x, eye.z) * 0.55 + t.mask(TREES, eye.x, eye.z) * 0.6, 0, 1);
        const blows = lerp(0.3, 1, smoothstep(1.5, 8, Math.hypot(wind.x, wind.z)));
        leaves.set(clamp(0.05 + 0.6 * woods + 0.75 * closed, 0, 1) * blows, 6 + 9 * woods + 62 * closed);
        // Down rides the warm air, but not up to the clouds.
        downs.value = 0.75 * smoothstep(260, 90, high);
        mesh.visible = high < 260;

        if (fresh) was.copy(eye);
        const moved = Math.hypot(eye.x - was.x, eye.y - was.y, eye.z - was.z);
        // Cutting to another place is not moving.
        if (dt > 0 && moved < 12) {
          const open = Math.max(stage.shutter, QUICK);
          const k = open / dt;
          slide.set(
            wind.x * open - (eye.x - was.x) * k,
            wind.y * open - (eye.y - was.y) * k,
            wind.z * open - (eye.z - was.z) * k,
          );
        } else if (moved >= 12) slide.set(0, 0, 0);
        was.copy(eye);
        fresh = false;

        // The box hangs in front of the camera, where they can be seen.
        const e = stage.camera.matrixWorld.elements;
        centre.set(eye.x - e[8] * BOX[0] * 0.3, eye.y - e[9] * BOX[1] * 0.3, eye.z - e[10] * BOX[2] * 0.3);
        for (const [i, p] of PACES.entries()) {
          const w = gone[i]!;
          w.x += wind.x * p.with * dt;
          w.y += (wind.y * 0.6 - p.sinks) * dt;
          w.z += wind.z * p.with * dt;
          const part = (v: number, box: number): number => v / box - Math.floor(v / box);
          shift[i]!.set(
            part(w.x - centre.x, BOX[0]),
            part(w.y - centre.y, BOX[1]),
            part(w.z - centre.z, BOX[2]),
          );
        }
      },
    };
  },
});
