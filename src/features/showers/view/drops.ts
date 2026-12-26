import {
  BufferAttribute,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from 'three';
import { hash2, type Vec3 } from '#kernel/index.ts';
import { ORDER } from '#view/order.ts';
import type { Quality } from '#view/quality.ts';
import type { Stage } from '#view/stage.ts';

const HOW_MANY: Record<Quality['id'], number> = { low: 1800, medium: 4000, high: 7000, ultra: 10000 };
/** Metres of air around the camera that they fall in. What leaves it on one side comes in on the other. */
const BOX = [24, 15, 24] as const;
/** How fast small drops and big ones fall, m/s. */
const FALLS = [6.1, 8.7] as const;
/** What moves past is drawn as long as the way it goes while the film is exposed, or at least for this long, seconds. */
const LONG = 1 / 55;

const VERTEX = /* glsl */ `
in vec3 position;  // which end of it, and which side
in vec4 aSpot;     // where it is in the box, and its luck
uniform vec3 uBox;
uniform vec3 uCentre;
uniform vec3 uShift[2];
uniform vec3 uSlide[2]; // how far it goes past the camera while a picture is taken
uniform float uHard;    // how hard it rains here, 0 to 1
flat out vec4 vColour;
centroid out vec2 vAt;
void main() {
  float luck = aSpot.w;
  int big = luck > 0.55 ? 1 : 0;
  vec3 p = uCentre + (fract(aSpot.xyz + uShift[big]) - 0.5) * uBox;
  vec3 to = uEye - p;
  float dist = length(to);
  to /= dist;
  float seen = smoothstep(uBox.x * 0.5, uBox.x * 0.36, dist) * smoothstep(0.8, 5.0, dist);
  if (fract(luck * 83.1) > uHard || seen < 0.01 || p.y < landHeight(p.xz)) { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); return; }
  // A rotor blows it aside.
  vec2 blast = washAt(p), own;
  p.xz += blast * 1.6;
  vec3 half_ = uSlide[big] * 0.5 + vec3(blast.x, 0.0, blast.y) * 0.12;
  // What an awning keeps off runs down it, and falls from its front edge in a few strings. That goes for much of what is
  // still above it too.
  int roof = roofOver(vec3(p.x, fract(luck * 57.3) < 0.6 ? p.y - uBox.y : p.y, p.z), own);
  if (roof >= 0) {
    vec4 e = uEaves[roof];
    float top = uRoof[roof].y, tall = max(1.0, top - landHeight(uRoof[roof].xz));
    if (p.y > top) p.y = top - tall + mod(p.y - top, tall);
    float string = floor(own.x / 0.27);
    float along = (string + 0.2 + 0.6 * hash12(vec2(string, float(roof) + 3.1))) * 0.27 + 0.02 * fract(luck * 19.3);
    float off = -e.w - 0.03 - 0.02 * fract(luck * 31.7);
    p.xz = uRoof[roof].xz + clamp(along, -e.z, e.z) * e.xy + off * vec2(-e.y, e.x);
    // It has only begun to fall.
    half_ *= 0.25 + 0.5 * sqrt(sat((top - p.y) / 3.0));
  }
  float pixel = 2.0 * dist / (projectionMatrix[1][1] * uScreen.y), thick = big == 1 ? 0.0052 : 0.0036;
  // Never thinner than most of a pixel. What it lacks in width it gives in strength.
  float wide = max(thick, 0.55 * pixel);
  vec3 q = p + half_ * position.x + normalize(cross(half_, to) + vec3(1e-5)) * position.y * wide;
  // A drop turns the picture behind it upside down: what one sees in it is mostly the sky.
  float sun = farLight(p);
  // A lamp behind it shines through. One on the eye's own side is hardly thrown back, or the landing light would be blinding.
  vec3 lit = vec3(0.0);
  if (uLamps > 0) for (int i = 0; i < LAMPS; i++) {
    if (i >= uLamps) break;
    vec3 l, light = lampAt(i, p, l);
    lit += min(light, 12.0) * (0.10 + 1.5 * pow(0.5 - 0.5 * dot(l, to), 6.0));
  }
  vec3 c = ambientAt(vec3(0.0, 1.0, 0.0)) * 0.62 + ambientAt(vec3(-to.x, 0.0, -to.z)) * 0.5
    + uSunLight * sun * (0.12 + 2.2 * pow(max(dot(-to, uSun), 0.0), 9.0)) + lit;
  vAt = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
  vec4 air = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, dist);
  vColour = vec4(c * air.a + air.rgb, 0.6 * seen * min(1.0, thick / wide));
}
`;

const FRAGMENT = /* glsl */ `
flat in vec4 vColour;
centroid in vec2 vAt; // thinner than a pixel: in the middle of one it could be far outside, and take light away
void main() {
  vec2 q = min(vAt * vAt, 1.0);
  // It fades toward both ends, as it was there for a shorter time.
  float a = vColour.a * (1.0 - q.y) * (1.0 - q.x * q.x);
  o = vec4(vColour.rgb * a, a);
}
`;

/** Falling rain around the camera, as streaks as long as the way each drop goes while a picture is taken. */
export class Drops {
  readonly #stage: Stage;
  readonly #mesh: Mesh;
  readonly #centre = new Vector3();
  readonly #shift = FALLS.map(() => new Vector3());
  readonly #slide = FALLS.map(() => new Vector3());
  readonly #hard = { value: 0 };
  /** How far each kind has fallen, and gone with the wind. */
  readonly #gone = FALLS.map(() => ({ x: 0, y: 0, z: 0 }));
  readonly #was = new Vector3();

  constructor(stage: Stage) {
    this.#stage = stage;
    const many = HOW_MANY[stage.quality.id];
    const g = new InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const spot = new Float32Array(many * 4);
    for (let i = 0; i < many * 4; i++) spot[i] = hash2(i >> 2, i & 3, 673);
    g.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4));
    g.instanceCount = many;
    const material = stage.material({
      name: 'rain',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      side: 2,
      uniforms: {
        uBox: { value: new Vector3(...BOX) },
        uCentre: { value: this.#centre },
        uShift: { value: this.#shift },
        uSlide: { value: this.#slide },
        uHard: this.#hard,
      },
    });
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    this.#mesh = new Mesh(g, material);
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = ORDER.rain;
    this.#mesh.visible = false;
    stage.scene.add(this.#mesh);
  }

  /** `wind` is the air around the camera, and `hard` how hard it rains there. */
  frame(dt: number, wind: Vec3, hard: number): void {
    const { camera, shutter } = this.#stage;
    const eye = camera.position;
    this.#hard.value = hard;
    this.#mesh.visible = hard > 0.01;
    const moved = this.#was.distanceTo(eye);
    if (dt > 0) {
      const open = Math.max(shutter, LONG);
      // Cutting to another place is not moving.
      const k = moved < 12 ? open / dt : 0;
      FALLS.forEach((falls, i) =>
        this.#slide[i]!.set(
          wind.x * open - (eye.x - this.#was.x) * k,
          (wind.y - falls) * open - (eye.y - this.#was.y) * k,
          wind.z * open - (eye.z - this.#was.z) * k,
        ),
      );
    }
    this.#was.copy(eye);
    const e = camera.matrixWorld.elements;
    // The box hangs in front of the camera, where they can be seen.
    this.#centre.set(
      eye.x - e[8] * BOX[0] * 0.32,
      eye.y - e[9] * BOX[1] * 0.32,
      eye.z - e[10] * BOX[2] * 0.32,
    );
    const part = (v: number, box: number): number => v / box - Math.floor(v / box);
    FALLS.forEach((falls, i) => {
      const w = this.#gone[i]!;
      w.x += wind.x * dt;
      w.y += (wind.y - falls) * dt;
      w.z += wind.z * dt;
      this.#shift[i]!.set(
        part(w.x - this.#centre.x, BOX[0]),
        part(w.y - this.#centre.y, BOX[1]),
        part(w.z - this.#centre.z, BOX[2]),
      );
    });
  }
}
