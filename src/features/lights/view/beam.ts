import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  Quaternion,
  Vector3,
  Vector4,
  type RawShaderMaterial,
} from 'three';
import { smoothstep, TAU } from '#kernel/index.ts';
import { BEAM_SOFT } from '#view/glsl/common.ts';
import { ORDER } from '#view/order.ts';
import type { Stage } from '#view/stage.ts';

/** Half the width of the beam, radians: where it begins to fade, and where it ends. */
const FULL = (9 * Math.PI) / 180;
const GONE = (33 * Math.PI) / 180;
export const EDGE = { full: Math.cos(FULL), gone: Math.cos(GONE) };

const VERTEX = /* glsl */ `
in vec3 position;
out vec3 vP;
void main() {
  vP = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

/**
 * What the air sends back of the beam: all of it along one look through the cone, worked out at once. The look goes in
 * at the wall that is drawn here, and out at the other wall, at the ground, or never.
 */
const FRAGMENT = /* glsl */ `
in vec3 vP;
uniform vec3 uFrom;
uniform vec3 uAim;
uniform vec3 uBeam;    // its light a metre away
uniform vec4 uFloor;   // the ground where it lands
uniform float uLong;   // how far the drawn beam goes
void main() {
  float t0 = distance(vP, uEye);
  vec3 d = (vP - uEye) / t0, q = uEye - uFrom;
  float da = dot(d, uAim), qa = dot(q, uAim), qd = dot(q, d), qq = dot(q, q);
  const float c2 = ${(EDGE.gone * EDGE.gone).toFixed(5)};
  float a = da * da - c2, b = qa * da - c2 * qd, c = qa * qa - c2 * qq;
  // One way through the wall is t0, so the other follows from the two together.
  float t1 = -2.0 * b / (abs(a) < 1e-5 ? 1e-5 : a) - t0;
  if (t1 < t0 || qa + da * t1 < 0.0) t1 = t0 + 400.0;
  float down = dot(uFloor.xyz, d);
  if (down < -1e-4) t1 = min(t1, -(dot(uFloor.xyz, uEye) + uFloor.w) / down);
  // In fog it is bright, but one does not see far into it, and it does not get far.
  float fog = uFog.y > 0.0 ? FOG_TAKES * uFog.y * sat((fogLevel(uFrom.xz) - uFrom.y) / FOG_SOFT) : 0.0;
  t1 = min(t1, t0 + 1.5 / max(fog, 1e-3));
  if (t1 <= t0) discard;
  // Between two points on a line, light that weakens with the square of the distance adds up to an angle.
  float h = sqrt(max(qq - qd * qd, 0.0) + ${BEAM_SOFT.toFixed(1)});
  float sum = (atan((t1 + qd) / h) - atan((t0 + qd) / h)) / h;
  // The middle of the way through is nearest to the middle of the beam.
  vec3 m = uEye + d * (t0 + min(t1, t0 + 60.0)) * 0.5;
  vec3 l = m - uFrom;
  float edge = sat((dot(l, uAim) * inversesqrt(max(dot(l, l), 1e-4)) - ${EDGE.gone.toFixed(5)}) * ${(1 / (EDGE.full - EDGE.gone)).toFixed(4)});
  float wisps = textureLod(uNoise, m.xz * 0.021 + vec2(uTime * 0.017, m.y * 0.03), 0.0).r + textureLod(uNoise, m.zy * 0.057 - uTime * 0.011, 0.0).g;
  float thick = 0.001 + 0.7 * mistAt(m) + 0.6 * fog * exp(-fog * length(l)) + (uRains > 0 ? 0.6 * RAIN_TAKES * rainAt(m.xz) : 0.0);
  // The air throws light mostly onward: a beam that comes toward you is far brighter than one that goes away. Whoever
  // flies behind it wants to see what it shows, and not the beam.
  float along = dot(d, uAim), toward = 0.04 + 0.5 * smoothstep(0.95, 0.1, along) + 2.4 * pow(sat(-along), 3.0);
  // Over a deep valley it does not reach the ground. It must not end there as if it had been cut off.
  float fades = 1.0 - smoothstep(0.5, 0.97, dot(vP - uFrom, uAim) / uLong);
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, t0);
  o = vec4(uBeam * (sum * edge * edge * thick * toward * fades * (0.55 + 0.45 * wisps) * air.a), 0.0);
}
`;

const cone = (sides: number): BufferGeometry => {
  const p: number[] = [0, 0, 0];
  const index: number[] = [];
  // Wide enough that its flat sides stay outside of the round beam.
  const wide = 1 / Math.cos(Math.PI / sides);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    p.push(Math.cos(a) * wide, Math.sin(a) * wide, -1);
    index.push(0, i + 1, ((i + 1) % sides) + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
};

const AHEAD = new Vector3(0, 0, -1);
const turn = new Quaternion();
const side = new Vector3();
const turned = new Vector3();

/** A beam of light in the air. In clear air there is hardly anything to see, in mist it stands like a pillar. */
export class Beam {
  readonly mesh: Mesh;
  readonly #from = new Vector3();
  readonly #aim = new Vector3(0, 0, -1);
  readonly #light = new Vector3();
  readonly #floor = new Vector4(0, 1, 0, 0);
  readonly #long = { value: 1 };

  constructor(stage: Stage) {
    const m: RawShaderMaterial = stage.material({
      name: 'beam',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      uniforms: {
        uFrom: { value: this.#from },
        uAim: { value: this.#aim },
        uBeam: { value: this.#light },
        uFloor: { value: this.#floor },
        uLong: this.#long,
      },
    });
    m.blending = AdditiveBlending;
    this.mesh = new Mesh(cone(28), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.lights;
    this.mesh.visible = false;
  }

  /** `long` is how far it is to the ground at `floor`, which lies as `up` says. Seen from `eye`. */
  show(
    eye: Vector3,
    from: Vector3,
    aim: Vector3,
    colour: Vector3,
    level: number,
    long: number,
    floor: Vector3,
    up: Vector3,
  ): void {
    this.mesh.visible = level > 0.01;
    if (!this.mesh.visible) return;
    this.#from.copy(from);
    this.#aim.copy(aim);
    this.#light.copy(colour).multiplyScalar(level);
    // The ground is a flat plane here. On a steep slope that plane goes up behind the slope, and past whoever looks: the
    // nearer it comes to them, the more it is turned to face the lamp instead.
    side.subVectors(eye, floor);
    const flat = smoothstep(0.32, 0.06, up.dot(side) / Math.max(side.length(), 1));
    side.copy(up).lerp(turned.copy(aim).negate(), flat).normalize();
    this.#floor.set(side.x, side.y, side.z, -side.dot(floor));
    // The far side of the pool is a good deal further away than its middle.
    const length = Math.min(long * 2.2 + 8, 260);
    this.#long.value = length;
    this.mesh.position.copy(from);
    this.mesh.quaternion.copy(turn.setFromUnitVectors(AHEAD, aim));
    this.mesh.scale.set(length * Math.tan(GONE), length * Math.tan(GONE), length);
  }
}
