import {
  BufferAttribute,
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three';
import type { Vec3 } from '#kernel/index.ts';
import { ORDER } from '#view/order.ts';
import type { Stage } from '#view/stage.ts';

/** Pieces a wire is drawn in, end to end. */
const PIECES = 14;

const VERTEX = /* glsl */ `
in vec3 position;  // how far along, and which side of it
in vec4 aFrom;     // one end, and how freely it swings
in vec4 aMiddle;   // where it is pulled to, and a number of its own
in vec4 aTo;       // the other end, and how bright it is: less than nothing if it is new
out vec3 vP;
out vec3 vAlong;
out float vSide;
flat out float vBright;
flat out vec2 vSunny;
void main() {
  float t = position.x;
  vec3 p = mix(mix(aFrom.xyz, aMiddle.xyz, t), mix(aMiddle.xyz, aTo.xyz, t), t);
  // The wind rocks it, and a rotor blows it aside.
  float loose = 4.0 * t * (1.0 - t) * aFrom.w;
  vec2 push = breezeAt(aMiddle.xz, aMiddle.w) * 0.8 + washAt(p) * 0.55;
  p.xz += push * loose;
  p.y += dot(push, push) * loose * 0.35;
  vec3 along = normalize(mix(aMiddle.xyz - aFrom.xyz, aTo.xyz - aMiddle.xyz, t) + vec3(1e-5));
  vec3 to = uEye - p;
  float dist = length(to);
  // Never thinner than a pixel and a half, or it would break up into dots, and no thinner on a finer screen.
  float pixel = 2.0 * dist / (projectionMatrix[1][1] * uScreen.y);
  float wide = max(0.0045, max(0.8 * pixel, 0.0008 * dist));
  p += normalize(cross(along, to)) * position.y * wide;
  vP = p;
  vAlong = along;
  vSide = position.y;
  vBright = aTo.w;
  vSunny = vec2(farLight(aMiddle.xyz) * nearShadow(p, uSun), aMiddle.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec3 vP;
in vec3 vAlong;
in float vSide;
flat in float vBright;
flat in vec2 vSunny;
void main() {
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, t = normalize(vAlong);
  // Old copper, nearly black, so that it stands out from any field below. Thin as it is, the eye finds it by its line, and
  // it is kept a little stronger than it would be on a photograph.
  float alpha = (0.42 + 0.52 * exp(-dist / 90.0)) * smoothstep(1.0, 0.35, abs(vSide)) * smoothstep(820.0, 300.0, dist);
  if (alpha < 0.004) discard;
  // Fresh off the drum it is still the colour of a new coin.
  vec3 colour = vBright < 0.0
    ? vec3(0.31, 0.132, 0.068) * -vBright
    : mix(vec3(0.03, 0.024, 0.018), vec3(0.022, 0.036, 0.03), fract(vSunny.y * 7.3)) * vBright;
  float side = sqrt(max(1.0 - pow(dot(t, uSun), 2.0), 0.0));
  float shine = sqrt(max(1.0 - pow(dot(t, normalize(uSun + v)), 2.0), 0.0));
  vec3 c = colour * (uSunLight * vSunny.x * side * 0.55 + ambientAt(vec3(0.0, 1.0, 0.0)) * 0.6 + ambientAt(vec3(0.0, -1.0, 0.0)) * 0.4);
  c += uSunLight * vSunny.x * vec3(0.9, 0.7, 0.5) * (pow(shine, 260.0) * 0.6 + pow(shine, 40.0) * 0.07);
  // In a landing light they shine out of the dark, which is the only way to find them at night.
  c += lampsOn(vP, v, 1.0) * vec3(0.30, 0.25, 0.19);
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, dist);
  o = vec4((c * air.a + air.rgb) * alpha, alpha);
}
`;

/** Draws wires: each one is a curve from one end to the other, pulled towards a middle point. */
export class WireMesh {
  readonly #from: InstancedBufferAttribute;
  readonly #middle: InstancedBufferAttribute;
  readonly #to: InstancedBufferAttribute;
  readonly #geometry: InstancedBufferGeometry;
  readonly #mesh: Mesh;
  readonly #most: number;
  #count = 0;

  constructor(stage: Stage, most: number) {
    this.#most = most;
    const g = (this.#geometry = new InstancedBufferGeometry());
    const spots: number[] = [];
    const faces: number[] = [];
    for (let i = 0; i <= PIECES; i++) {
      spots.push(i / PIECES, -1, 0, i / PIECES, 1, 0);
      if (i < PIECES) faces.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
    g.setIndex(faces);
    const each = (): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    g.setAttribute('aFrom', (this.#from = each()));
    g.setAttribute('aMiddle', (this.#middle = each()));
    g.setAttribute('aTo', (this.#to = each()));
    g.instanceCount = 0;
    const material = stage.material({
      name: 'wires',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      side: 2,
    });
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    this.#mesh = new Mesh(g, material);
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = ORDER.wires;
    stage.scene.add(this.#mesh);
  }

  begin(): void {
    this.#count = 0;
  }

  /**
   * `swing` is how many metres a breeze moves its middle, more or less. `bright` is how much light it gives back, and less
   * than nothing means new copper.
   */
  add(from: Vec3, middle: Vec3, to: Vec3, swing: number, luck: number, bright = 1): void {
    if (this.#count >= this.#most) return;
    const i = this.#count++;
    this.#from.setXYZW(i, from.x, from.y, from.z, swing);
    this.#middle.setXYZW(i, middle.x, middle.y, middle.z, luck);
    this.#to.setXYZW(i, to.x, to.y, to.z, bright);
  }

  end(): void {
    this.#geometry.instanceCount = this.#count;
    this.#mesh.visible = this.#count > 0;
    for (const a of [this.#from, this.#middle, this.#to]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.#count * 4);
      a.needsUpdate = this.#count > 0;
    }
  }
}
