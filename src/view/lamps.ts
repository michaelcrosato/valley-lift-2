import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  Sphere,
  Vector4,
  Object3D,
  Vector3,
  type Frustum,
  type RawShaderMaterial,
} from 'three';
import { smoothstep } from '#kernel/index.ts';
import { float } from '#world/glsl.ts';
import type { WorldMaterialOptions } from './materials.ts';
import { ORDER } from './order.ts';
import type { Uniforms } from './pass.ts';

/** Something that shines. Its numbers are read for every picture, so change them whenever you like. */
export interface Lamp {
  /** Where it is. Follows by itself when the lamp hangs on something. */
  readonly at: Vector3;
  /** What it hangs on. When that is not in the picture, the lamp is off. */
  readonly on?: Object3D;
  /** Its light one metre away, at night. The full moon gives about 0.2. By day a lamp hardly shows, see Daylight.lamps. */
  readonly colour: Vector3;
  /** How much of that there is right now. 0 is off. */
  level: number;
  /** Off for as long as this says no. */
  readonly when?: () => boolean;
  /** It is only dark in between, so nothing else takes its place meanwhile. */
  readonly flashes?: boolean;
  /** Nothing of it arrives beyond this many metres. */
  reach: number;
  /**
   * A beam points somewhere, and has an end to the side: the cosines of where it begins to fade and where it is gone. It
   * comes from a big reflector, so it does not get much stronger right in front of it.
   */
  readonly beam?: { readonly aim: Vector3; readonly full: number; readonly gone: number };
  /** Its light comes from this many metres above it, so that a lamp on the ground lights more than its own foot. */
  lift?: number;
  /** Metres across of the glow you see around it, also from far away. 0 for a lamp that shows only by what it lights. */
  readonly glow: number;
  /** How much of that glow is left in full sun. Next to nothing, unless it is meant to be seen by day. */
  readonly byDay?: number;
  /** How restless it is: 0 for a bulb, up to 1 for an open fire. */
  readonly flicker?: number;
}

/** Whether something hangs in a scene, and nothing it hangs on is hidden. */
const shows = (o: Object3D): boolean => {
  let at: Object3D | null = o;
  for (; at.parent; at = at.parent) if (!at.visible) return false;
  return 'isScene' in at;
};

/** Between 0 and 1, never the same twice in a row, and different for every lamp. */
const flare = (time: number, seed: number): number =>
  0.5 +
  0.22 * Math.sin(time * 7.3 + seed) +
  0.16 * Math.sin(time * 12.7 + seed * 2.3) +
  0.12 * Math.sin(time * 23.1 + seed * 5.1);

/** Glows drawn at once. More lamps than this in one valley would be a city. */
const GLOWS = 96;

/** Half as wide as a glow is at most: so much at the lamp itself, metres, and so much more for every metre away from it. */
const CLOSE = { least: 0.03, grows: 0.024 } as const;
/** How much further than its own width one can still make out the glow. */
const SPREADS = 1.9;
const VERTEX = /* glsl */ `
in vec3 position;
in vec4 aAt;           // where, and how wide the glow is
in vec3 aShine;
out vec2 vC;
flat out vec3 vShine;
flat out vec4 vHalo;   // its light, and how much wider it is than the lamp
void main() {
  vec4 c = viewMatrix * vec4(aAt.xyz, 1.0);
  float dist = length(c.xyz);
  // The glow is in the eye and not around the lamp, so it does not grow in the picture for whoever steps up to it. From
  // afar it is a point, and a point of light does not get smaller than the eye can see. It gets weaker.
  float size = min(aAt.w * 0.5, ${float(CLOSE.least)} + ${float(CLOSE.grows)} * dist), least = 3.2 * dist / (projectionMatrix[1][1] * uScreen.y);
  float wide = max(size, least), span = wide * ${float(SPREADS)};
  vec4 clip = projectionMatrix * c;
  vec4 air = airBetween(clip.xy / max(clip.w, 0.1) * 0.5 + 0.5, dist);
  vC = position.xy;
  vShine = aShine * air.a * pow(size / wide, 1.2);
  // In rain and fog there is a ball of light around it, and that is seen for longer than the lamp itself.
  vHalo = vec4(0.0, 0.0, 0.0, ${float(SPREADS)});
  if (uVeils > 0) {
    float left = pastVeil(textureLod(uVeil, clip.xy / max(clip.w, 0.1) * 0.5 + 0.5, 0.0), dist);
    float ball = min(0.09 * dist, 7.0) * (1.0 - left);
    if (ball > span) {
      vHalo = vec4(aShine * (0.5 * (1.0 - left) * pow(left, 0.4) * pow(size / ball, 0.7)), ball / wide);
      span = ball;
    }
  }
  // Comes a little toward the eye, out of whatever it hangs on.
  c.xyz *= 1.0 - min(0.3 / dist, 0.5);
  c.xy += position.xy * span;
  gl_Position = projectionMatrix * c;
}
`;
const FRAGMENT = /* glsl */ `
in vec2 vC;
flat in vec3 vShine;
flat in vec4 vHalo;
void main() {
  float r = length(vC), q = r * vHalo.w, soft = sat(1.0 - r), fades = sat(1.0 - q / ${float(SPREADS)});
  // The eye sees no end to it: it falls off like light does, and is long next to nothing where it stops.
  float glow = 0.5 * fades * fades / (1.0 + 24.0 * q * q) + smoothstep(0.2, 0.05, q) * 1.5;
  // In the middle sits whatever burns, too bright to have a colour.
  vec3 burns = mix(vShine, vec3(max(vShine.r, max(vShine.g, vShine.b))), 0.6 * smoothstep(0.17, 0.03, q));
  o = vec4(burns * glow + vHalo.rgb * (soft * soft * exp(-3.0 * r)), 0.0);
}
`;

/**
 * All the lamps in the valley. Only the few that matter most for a picture light what is around them, and the last of
 * those fades out before another takes its place. Every one has a glow that is seen from afar.
 */
export class Lamps {
  readonly mesh: Mesh;
  readonly #all = new Set<Lamp>();
  readonly #count = { value: 0 };
  readonly #at: Vector4[];
  readonly #light: Vector4[];
  readonly #aim: Vector4[];
  readonly #glowAt: InstancedBufferAttribute;
  readonly #shine: InstancedBufferAttribute;
  readonly #geometry = new InstancedBufferGeometry();
  readonly #ball = new Sphere();
  /** The strongest so far, best first, with one to spare: that one says how strong a lamp has to be to count. */
  readonly #best: { lamp: Lamp | undefined; weight: number }[];
  /** How bright lamps look now, see Daylight.lamps. */
  readonly #power: () => number;

  /** `most` is how many can light things at once. */
  constructor(
    most: number,
    shared: Uniforms,
    material: (o: WorldMaterialOptions) => RawShaderMaterial,
    power: () => number,
  ) {
    this.#power = power;
    const each = (): Vector4[] => Array.from({ length: most }, () => new Vector4(0, 0, 0, -1));
    this.#at = each();
    this.#light = each();
    this.#aim = each();
    this.#best = Array.from({ length: most + 1 }, () => ({ lamp: undefined, weight: 0 }));
    shared.uLamps = this.#count;
    shared.uLampAt = { value: this.#at };
    shared.uLampLight = { value: this.#light };
    shared.uLampAim = { value: this.#aim };

    this.#glowAt = new InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4);
    this.#shine = new InstancedBufferAttribute(new Float32Array(GLOWS * 3), 3);
    this.#geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    this.#geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.#geometry.setAttribute('aAt', this.#glowAt);
    this.#geometry.setAttribute('aShine', this.#shine);
    this.#geometry.instanceCount = 0;
    const m = material({ name: 'glow', vertex: VERTEX, fragment: FRAGMENT, transparent: true });
    m.blending = AdditiveBlending;
    this.mesh = new Mesh(this.#geometry, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.lights;
  }

  #bright({ level, flicker, at }: Lamp, power: number, time: number): number {
    return level * power * (flicker ? 1 - flicker * 0.7 * flare(time, at.x + at.z) : 1);
  }

  /** How much of a lamp's own shine the eye gets. In a beam it is blinding, beside it there is a pale lamp. */
  #facing({ at, beam, colour }: Lamp, eye: Vector3): number {
    if (!beam) return 1;
    const { aim, full, gone } = beam;
    const d = Math.max(eye.distanceTo(at), 0.1);
    const along = (aim.x * (eye.x - at.x) + aim.y * (eye.y - at.y) + aim.z * (eye.z - at.z)) / d;
    return (0.06 + smoothstep(gone - 0.1, full, along)) * (30 / Math.max(colour.x, colour.y, colour.z, 1));
  }

  /** Returns a function that takes it away again. */
  add(lamp: Lamp): () => void {
    this.#all.add(lamp);
    return () => this.#all.delete(lamp);
  }

  /** Takes away all lamps that hang on something. */
  remove(from: Object3D): void {
    for (const lamp of this.#all)
      for (let o: Object3D | null = lamp.on ?? null; o; o = o.parent) if (o === from) this.#all.delete(lamp);
  }

  /** Hangs a lamp on something, at a spot in its own axes. Change its `level` to switch it. */
  hang(on: Object3D, at: readonly [number, number, number], lamp: Omit<Lamp, 'at' | 'on'>): Lamp {
    const hook = new Object3D();
    hook.position.set(...at);
    on.add(hook);
    const hung = { ...lamp, at: new Vector3(), on: hook };
    this.add(hung);
    return hung;
  }

  /** Chooses which lamps light this picture. */
  choose(eye: Vector3, sight: Frustum, time: number): void {
    const power = this.#power();
    const best = this.#best;
    for (const b of best) {
      b.lamp = undefined;
      b.weight = 0;
    }
    let glows = 0;
    for (const lamp of this.#all) {
      // By day there is no need to look any further.
      const most = lamp.flashes ? 1 : lamp.level;
      const { at, on, colour, reach, glow, byDay = 0 } = lamp;
      if (most * Math.max(power, byDay) < 0.02 || lamp.when?.() === false) continue;
      if (on) {
        if (!shows(on)) continue;
        at.setFromMatrixPosition(on.matrixWorld);
      }
      if (glow > 0 && glows < GLOWS) {
        const k = this.#bright(lamp, Math.max(power, byDay), time) * this.#facing(lamp, eye);
        this.#glowAt.setXYZW(glows, at.x, at.y, at.z, glow);
        this.#shine.setXYZ(glows, colour.x * k, colour.y * k, colour.z * k);
        glows++;
      }
      if (reach <= 0 || most * power < 0.02 || !sight.intersectsSphere(this.#ball.set(at, reach))) continue;
      // What counts is how much of the picture its light fills, and how strong it is there.
      const away = Math.max(eye.distanceTo(at) - reach * 0.4, 1);
      let weight = (Math.max(colour.x, colour.y, colour.z) * most * power * reach) / (away * away);
      let held: Lamp | undefined = lamp;
      for (const b of best) {
        if (weight <= b.weight) continue;
        [b.lamp, held] = [held, b.lamp];
        [b.weight, weight] = [weight, b.weight];
      }
    }
    const spare = best.at(-1)!.weight;
    let n = 0;
    for (let i = 0; i < best.length - 1; i++) {
      const { lamp, weight } = best[i]!;
      if (!lamp) break;
      const k = this.#bright(lamp, power, time) * (spare > 0 ? smoothstep(1, 1.6, weight / spare) : 1);
      if (k <= 0) continue;
      const { at, colour, reach, beam, lift = 0 } = lamp;
      this.#at[n]!.set(at.x, at.y + lift, at.z, 1 / (reach * reach));
      this.#light[n]!.set(colour.x * k, colour.y * k, colour.z * k, beam ? 1 / (beam.full - beam.gone) : 1);
      if (beam) this.#aim[n]!.set(beam.aim.x, beam.aim.y, beam.aim.z, beam.gone);
      else this.#aim[n]!.set(0, 0, 0, -1);
      n++;
    }
    this.#count.value = n;
    this.#geometry.instanceCount = glows;
    this.mesh.visible = glows > 0;
    if (glows > 0) {
      this.#glowAt.needsUpdate = true;
      this.#shine.needsUpdate = true;
    }
  }
}
