import { InstancedBufferAttribute, Mesh, Sphere, Vector3, type Object3D } from 'three';
import { hash2, lerp, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import type { Place } from '#features/places/api.ts';
import { rainAt, wetAt } from '#features/showers/api.ts';
import { ORDER } from '#view/order.ts';
import type { Stage } from '#view/stage.ts';
import { streaks, streakShape } from '#view/streaks.ts';
import { dripsAt, roofed, runsOff, stringsOf } from '../roofs.ts';

/** Drops on their way down in one string at a time, and what flies up again where they land. */
const DROPS = 4;
const SPLASH = 4;
/** Metres beyond which nobody sees it. */
const REACH = 85;
/** Seconds between two looks at how much runs. */
const LOOK = 0.25;

const VERTEX = /* glsl */ `
in vec4 aLip;  // where it leaves the slates, and how far it is to the ground
in vec4 aLuck; // the luck of its string, what it is, its own luck, and its number or which way it flies
uniform float uRuns; // how much runs off the roofs, 0 to 1
uniform float uOpen; // seconds that each picture takes
const float G = 9.81;
const float DROPS = ${DROPS.toFixed(1)};
void main() {
  float near = distance(uEye, aLip.xyz), kind = aLuck.y;
  float seen = smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.6).toFixed(1)}, near) * smoothstep(0.3, 1.2, distance(uEye.xz, aLip.xz));
  // The less there is, the fewer slates it runs from, and the fewer drops come off each of them.
  float much = sat((uRuns * 1.25 - aLuck.x) * 3.0) * uRuns;
  if (seen * much < 0.01) { hidden(); return; }
  vec3 p = aLip.xyz;
  if (kind < 0.5) {
    // Where much comes down, it hangs together for a while.
    float tall = 0.75 * much * (0.6 + 0.8 * aLuck.z), sway = 0.012 * sin(uTime * (5.0 + 4.0 * aLuck.z) + aLuck.x * 40.0);
    if (tall < 0.05) { hidden(); return; }
    p += vec3(sway, -0.95 * tall, sway);
    streak(p, vec3(sway, -tall, sway), 0.0035, 0.8 * seen);
    return;
  }
  // One drop after the other, each a little late, and some of them missing.
  float fall = sqrt(2.0 * aLip.w / G), every = fall / DROPS, beat = uTime / every + aLuck.x * 7.0;
  bool lands = kind > 1.5; // 2 is from the drop that is landing, 3 from the one before
  float n = floor(beat) - (lands ? DROPS - 2.0 + kind : aLuck.w), late = 0.6 * hash12(vec2(mod(n, 977.0), aLuck.x * 91.0));
  float age = (beat - n - late) * every - (lands ? fall : 0.0);
  if (age < 0.0 || hash12(vec2(aLuck.x * 57.0, mod(n, 983.0))) > 0.15 + much) { hidden(); return; }
  if (lands) {
    // Up again from the ground in every direction, small and not for long.
    float up = 0.8 + 0.6 * aLuck.z, way = aLuck.w * 6.2832 + 2.4 * mod(n, 5.0);
    if (age > 2.0 * up / G) { hidden(); return; }
    vec3 v = vec3(0.55 * cos(way), up - 0.5 * G * age, 0.55 * sin(way));
    p += v * age + vec3(0.0, 0.01 - aLip.w, 0.0);
    v.y -= 0.5 * G * age;
    streak(p, v * uOpen * 0.5, 0.0028, seen);
    return;
  }
  if (age > fall) { hidden(); return; }
  p.y -= 0.5 * G * age * age;
  // A rotor blows it aside.
  vec2 blast = washAt(p) * age;
  p.xz += blast * age;
  vec3 v = vec3(2.0 * blast.x, -G * age, 2.0 * blast.y);
  // One that has only begun to fall is as long as it is thick, and not less.
  streak(p, v * uOpen * 0.5 - vec3(0.0, 0.008, 0.0), 0.0045, seen);
}
`;

/** What runs off the roofs of Sorrel in the rain and for a while after: threads at the slates, drops, and small splashes. */
export class Falls {
  readonly #stage: Stage;
  readonly #place: Place;
  readonly #runs = { value: 0 };
  readonly #open = { value: 0.01 };
  readonly #falls: readonly Mesh[];
  #to = 0;
  #wait = 0;

  /** `town` is the model that the roofs belong to, where it stands in the world. */
  constructor(stage: Stage, world: World, place: Place, town: Object3D) {
    this.#stage = stage;
    this.#place = place;
    const material = streaks(stage, {
      ...{ name: 'eaves', vertex: VERTEX, uniforms: { uRuns: this.#runs, uOpen: this.#open } },
    });
    const ground = world.use(Ground);
    town.updateMatrixWorld();
    this.#falls = roofed.map((house, k) => {
      const strings = stringsOf(house);
      // A late drop is still falling when the next but three has set off, so there is one more of them.
      const each = 1 + DROPS + 1 + SPLASH;
      const lips = new Float32Array(strings.length * each * 4);
      const lucks = new Float32Array(strings.length * each * 4);
      const at = new Vector3();
      const middle = new Vector3();
      strings.forEach(({ side, along }, i) => {
        const lip = dripsAt(house, side, along);
        town.localToWorld(at.set(lip.x, lip.y, lip.z));
        middle.addScaledVector(at, 1 / strings.length);
        const deep = Math.max(0.5, at.y - ground.top(at.x, at.z));
        const luck = hash2(i, k, 311);
        for (let j = 0; j < each; j++) {
          const o = (i * each + j) * 4;
          lips.set([at.x, at.y, at.z, deep], o);
          const kind = j === 0 ? 0 : j <= DROPS + 1 ? 1 : 2 + (j % 2);
          const number = kind === 1 ? j - 1 : hash2(i, j + k * 9, 313);
          lucks.set([luck, kind, hash2(i * each + j, k, 312), number], o);
        }
      });
      const g = streakShape();
      g.setAttribute('aLip', new InstancedBufferAttribute(lips, 4));
      g.setAttribute('aLuck', new InstancedBufferAttribute(lucks, 4));
      g.instanceCount = strings.length * each;
      g.boundingSphere = new Sphere(middle, Math.hypot(house.reach, house.half) + 5);
      const mesh = new Mesh(g, material);
      mesh.renderOrder = ORDER.rain;
      mesh.visible = false;
      stage.scene.add(mesh);
      return mesh;
    });
  }

  frame(world: World, dt: number): void {
    const { x, z } = this.#place;
    const eye = this.#stage.camera.position;
    if ((this.#wait -= dt) <= 0) {
      this.#wait = LOOK;
      const here = Math.hypot(eye.x - x, eye.z - z) < 90 + REACH;
      this.#to = here ? runsOff(rainAt(world, x, z), wetAt(world, x, z)) : 0;
    }
    // A roof takes a few seconds to fill, and longer to run dry.
    const runs = this.#runs;
    runs.value = lerp(this.#to, runs.value, Math.exp(-dt * (this.#to > runs.value ? 0.5 : 0.2)));
    if (runs.value < 0.01 && this.#to === 0) runs.value = 0;
    this.#open.value = Math.max(this.#stage.shutter, 1 / 70);
    for (const mesh of this.#falls) {
      const { center, radius } = mesh.geometry.boundingSphere!;
      mesh.visible = runs.value > 0 && center.distanceTo(eye) < REACH + radius;
    }
  }
}
