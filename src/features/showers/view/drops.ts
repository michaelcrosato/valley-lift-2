import { InstancedBufferAttribute, Mesh, Vector3 } from 'three';
import { hash2, type Vec3 } from '#kernel/index.ts';
import { ORDER } from '#view/order.ts';
import type { Quality } from '#view/quality.ts';
import type { Stage } from '#view/stage.ts';
import { streaks, streakShape } from '#view/streaks.ts';

const HOW_MANY: Record<Quality['id'], number> = { low: 1800, medium: 4000, high: 7000, ultra: 10000 };
/** Metres of air around the camera that they fall in. What leaves it on one side comes in on the other. */
const BOX = [24, 15, 24] as const;
/** How fast small drops and big ones fall, m/s. */
const FALLS = [6.1, 8.7] as const;
/** What moves past is drawn as long as the way it goes while the film is exposed, or at least for this long, seconds. */
const LONG = 1 / 55;

const VERTEX = /* glsl */ `
in vec4 aSpot;          // where it is in the box, and its luck
uniform vec3 uBox;
uniform vec3 uCentre;
uniform vec3 uShift[2];
uniform vec3 uSlide[2]; // how far it goes past the camera while a picture is taken
uniform float uHard;    // how hard it rains here, 0 to 1
void main() {
  float luck = aSpot.w;
  int big = luck > 0.55 ? 1 : 0;
  vec3 p = uCentre + (fract(aSpot.xyz + uShift[big]) - 0.5) * uBox;
  float dist = distance(uEye, p);
  float seen = smoothstep(uBox.x * 0.5, uBox.x * 0.36, dist) * smoothstep(0.8, 5.0, dist);
  if (fract(luck * 83.1) > uHard || seen < 0.01 || p.y < landHeight(p.xz)) { hidden(); return; }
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
  streak(p, half_, big == 1 ? 0.0052 : 0.0036, seen);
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
    const g = streakShape();
    const spot = new Float32Array(many * 4);
    for (let i = 0; i < many * 4; i++) spot[i] = hash2(i >> 2, i & 3, 673);
    g.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4));
    g.instanceCount = many;
    const material = streaks(stage, {
      name: 'rain',
      vertex: VERTEX,
      uniforms: {
        uBox: { value: new Vector3(...BOX) },
        uCentre: { value: this.#centre },
        uShift: { value: this.#shift },
        uSlide: { value: this.#slide },
        uHard: this.#hard,
      },
    });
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
