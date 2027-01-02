import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  Mesh,
  Vector2,
  Vector4,
} from 'three';
import { clamp, clamp01, lerp, smoothstep, wrapAngle } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { Dog, STEP } from './api.ts';
import { strideOf } from './gait.ts';
import { body, COAT, EYE, NOSE } from './view/body.ts';
import { bend, clothe, newBones, Posture } from './view/pose.ts';

/** Metres at which nobody can tell it from a stone any more. */
const GONE = 320;
/** Layers of hair, one over the other, right next to it. */
const MOST = 14;

/** Where a point is, once the dog has bent and stands where it stands. */
const PLACED = /* glsl */ `
uniform vec4 uDog;     // where it stands, and which way it looks
uniform float uTilt; // how steep that is, along the dog
vec3 placed(vec3 p, float moves) {
  float c = cos(uTilt), s = sin(uTilt);
  p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
  c = cos(uDog.w);
  s = sin(uDog.w);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + uDog.xyz * moves;
}
`;

const VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec3 aRest;
in vec3 aLook;  // what it is, how long its hair is, and how much sky it sees
uniform vec2 uHair;  // how many layers there are, and how much of its length the rain has left
${PLACED}
out vec3 vP;
out vec3 vN;
out vec3 vOwn;
out vec3 vLook;
out float vUp;
void main() {
  // The furthest layer of all is drawn alone, where the hair ends for the eye.
  vUp = uHair.x < 1.5 ? 0.6 : float(gl_InstanceID) / (uHair.x - 1.0);
  if (gl_InstanceID > 0 && aLook.y <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  float hair = aLook.y * uHair.y * vUp;
  // It grows outwards and hangs down.
  vec3 p = position + normalize(normal) * hair;
  p.y -= 0.45 * vUp * hair;
  vP = placed(p, 1.0);
  vN = placed(normal, 0.0);
  vOwn = aRest;
  vLook = aLook;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

const SHADOW_VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec3 aLook;
${PLACED}
void main() {
  gl_Position = projectionMatrix * viewMatrix * vec4(placed(position + normalize(normal) * aLook.y * 0.5, 1.0), 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec3 vP;
in vec3 vN;
in vec3 vOwn;
in vec3 vLook;
in float vUp;
uniform vec2 uHair;
uniform float uSoaked;
float bit(vec3 c) {
  c = fract(c * vec3(0.1031, 0.1030, 0.0973));
  c += dot(c, c.yxz + 33.33);
  return fract((c.x + c.y) * c.z);
}
/** Where it is black, white and brown. */
vec3 coat(vec3 p) {
  float n = 0.012 * (bit(floor(p * 90.0) + 40.0) - 0.5), white = 0.0, brown = 0.0, across = abs(p.x);
  if (p.z < -0.33 && p.y > 0.6) {
    white = max(smoothstep(0.013, 0.006, across + n - 0.02 * smoothstep(-0.46, -0.52, p.z)), smoothstep(-0.5, -0.525, p.z + n));
    brown = smoothstep(0.013, 0.006, length(vec3(across - 0.026, 1.2 * (p.y - 0.722), 0.8 * (p.z + 0.462))));
  } else if (p.y < 0.36) white = p.z < 0.0 ? smoothstep(0.33, 0.26, p.y + n) : smoothstep(0.13, 0.09, p.y + n);
  if (p.z < -0.12 && !(p.z < -0.36 && p.y > 0.63))
    white = max(white, smoothstep(-0.185, -0.215, p.z + 0.75 * (p.y - 0.55) + n) * smoothstep(-0.12, -0.17, p.z + n));
  if (p.z > 0.45) white = max(white, smoothstep(0.27, 0.23, p.y + n));
  return mix(mix(vec3(0.022, 0.019, 0.018), vec3(0.30, 0.15, 0.06), brown), vec3(0.62, 0.57, 0.49), white);
}
void main() {
  float dist = distance(vP, uEye), hair = vLook.y;
  if (dither(gl_FragCoord.xy) < smoothstep(${(GONE * 0.8).toFixed(1)}, ${GONE.toFixed(1)}, dist)) discard;
  if (vUp > 0.0 && uHair.x > 1.5) {
    // Every hair is one cell of a grid all the way up, and cells no smaller than the eye can tell apart.
    float fine = 250.0 / exp2(max(floor(log2(max(dist, 0.1) / 3.2)), 0.0));
    vec3 along = vOwn + vec3(0.0, 0.6, -1.3) * vUp * hair;
    if (bit(floor(along * fine * vec3(1.0, 1.0, 0.55)) + 500.0) < vUp * (0.95 - 0.25 * uSoaked)) discard;
  }
  vec3 v = (uEye - vP) / dist, n = normalize(vN);
  float sun = farLight(vP) * nearShadow(vP, n);
  vec3 albedo;
  float rough = 0.72, gloss = 0.35, fur = 0.0;
  if (vLook.x < ${(COAT + 0.5).toFixed(1)}) {
    albedo = coat(vOwn);
    fur = smoothstep(0.0, 0.004, hair);
    // Little light gets down between the hairs.
    albedo *= mix(1.0, 0.55 + 0.6 * vUp, fur);
    // Nobody washes it.
    albedo = mix(albedo, vec3(0.17, 0.125, 0.08), 0.32 * smoothstep(0.3, 0.02, vOwn.y));
    albedo *= 1.0 - 0.4 * uSoaked;
    rough = mix(rough, 0.42, uSoaked);
  } else if (vLook.x < ${(NOSE + 0.5).toFixed(1)}) {
    albedo = vec3(0.013, 0.012, 0.012);
    rough = 0.3;
    gloss = 0.8;
  } else if (vLook.x < ${(EYE + 0.5).toFixed(1)}) {
    albedo = vec3(0.045, 0.022, 0.008);
    rough = 0.08;
    gloss = 1.0;
  } else {
    albedo = vec3(0.52, 0.17, 0.16);
    rough = 0.35;
    gloss = 0.7;
  }
  vec3 c = lit(Surface(albedo, rough, 0.0, n, vLook.z, 0.0, gloss), vP, v, sun);
  // The ends of the hair light up against the sun, on black as well as on white.
  float edge = pow(1.0 - max(dot(n, v), 0.0), 3.0), against = pow(max(dot(-v, uSun), 0.0), 2.0);
  c += fur * edge * (albedo + 0.03) * (uSunLight * sun * (0.2 + 1.2 * against) * smoothstep(-0.6, 0.3, dot(n, uSun)) + 0.3 * ambientAt(n)) * vLook.z;
  o = finish(c, dist);
}
`;

export default defineView({
  id: 'dog',
  create({ stage }) {
    const dog = body();
    const position = new BufferAttribute(new Float32Array(dog.position), 3).setUsage(DynamicDrawUsage);
    const normal = new BufferAttribute(new Float32Array(dog.normal), 3).setUsage(DynamicDrawUsage);
    const look = new BufferAttribute(dog.look, 3);
    const index = new BufferAttribute(dog.index, 1);
    const g = new InstancedBufferGeometry();
    g.setAttribute('aRest', new BufferAttribute(dog.position, 3));
    const plain = new BufferGeometry();
    for (const h of [g, plain])
      h.setAttribute('position', position)
        .setAttribute('normal', normal)
        .setAttribute('aLook', look)
        .setIndex(index);

    const uDog = { value: new Vector4() };
    const uTilt = { value: 0 };
    const uHair = { value: new Vector2(1, 1) };
    const uSoaked = { value: 0 };
    const mesh = new Mesh(
      g,
      stage.material({
        name: 'dog',
        vertex: VERTEX,
        fragment: FRAGMENT,
        uniforms: { uDog, uTilt, uHair, uSoaked },
      }),
    );
    mesh.frustumCulled = false;
    mesh.visible = false;
    stage.scene.add(mesh);
    const shadow = stage.shadowMaterial({ name: 'dog', vertex: SHADOW_VERTEX, uniforms: { uDog, uTilt } });
    stage.cast(new Mesh(plain, shadow), mesh, { near: true, mid: true }).frustumCulled = false;

    const bones = newBones();
    let posture = new Posture();
    let fresh = true;
    return {
      frame({ alpha, dt, world }) {
        const d = world.state(Dog);
        const eye = stage.camera.position;
        const away = Math.hypot(d.x - eye.x, d.z - eye.z);
        mesh.visible = d.stage !== 'hidden' && away < GONE;
        if (!mesh.visible) return;
        const ground = world.use(Ground);
        const t = clamp01((world.time - d.at + alpha / 120) / STEP);
        const went = Math.hypot(d.x - d.px, d.z - d.pz);
        const x = lerp(d.px, d.x, t);
        const z = lerp(d.pz, d.z, t);
        const y = ground.top(x, z);
        const heading = d.was + wrapAngle(d.heading - d.was) * t;
        const speed = went / STEP;

        let [yaw, up] = [0, 0];
        if (d.look) {
          const [lx, lz] = [d.look.x - x, d.look.z - z];
          const far = Math.hypot(lx, lz);
          yaw = wrapAngle(Math.atan2(lx, -lz) - heading);
          up = Math.atan2(ground.top(d.look.x, d.look.z) + d.look.up - y - 0.6, far);
          // What is behind it, it does not turn its head for.
          yaw *= smoothstep(2.6, 1.9, Math.abs(yaw));
        }
        // After a jump it does not get up from where it no longer is.
        if (went > 3 || fresh) posture.jump(d.holds);
        fresh = false;
        const since = world.time - d.barked;
        const barks = since < 0.3 ? Math.sin(Math.PI * clamp01(since / 0.24)) : 0;
        const pose = posture.next(
          {
            holds: since < 1.1 && d.holds === 'stands' ? 'barks' : d.holds,
            ...{ speed, way: d.way - (went / strideOf(speed)) * (1 - t), yaw, up },
            ...{ wags: d.wags, pants: d.pants, barks },
          },
          Math.min(dt, 0.1),
        );
        bend(pose, bones);
        clothe(dog, bones, dog.position, position.array as Float32Array);
        clothe(dog, bones, dog.normal, normal.array as Float32Array, true);
        position.needsUpdate = true;
        normal.needsUpdate = true;

        const [hx, hz] = [Math.sin(heading) * 0.3, -Math.cos(heading) * 0.3];
        const rise = ground.top(x + hx, z + hz) - ground.top(x - hx, z - hz);
        uDog.value.set(x, y, z, heading);
        uTilt.value = clamp(Math.atan2(rise, 0.6), -0.45, 0.45);
        // From far away one layer does.
        const near = Math.hypot(away, y - eye.y);
        const layers = near > 45 ? 1 : Math.round(lerp(MOST, 5, smoothstep(5, 40, near)));
        g.instanceCount = layers;
        uSoaked.value = clamp01(d.wet * 1.4);
        uHair.value.set(layers, 1 - 0.45 * uSoaked.value);
      },
      reset() {
        posture = new Posture();
        fresh = true;
      },
    };
  },
});
