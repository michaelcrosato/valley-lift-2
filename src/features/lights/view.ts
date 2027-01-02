import { Vector3 } from 'three';
import {
  clamp,
  damp,
  lerp,
  quat,
  rotate3,
  smoothstep,
  vec3,
  type Entity,
  type World,
} from '#kernel/index.ts';
import {
  AIRFRAMES,
  Craft,
  Hanging,
  type Airframe,
  type CraftData,
  type HangingData,
} from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { defineView } from '#view/feature.ts';
import type { Lamp } from '#view/lamps.ts';
import { BEAM_SOFT } from '#view/glsl/common.ts';
import type { Stage } from '#view/stage.ts';
import { Lights } from './api.ts';
import { Beam, EDGE } from './view/beam.ts';

/** Hot white, a little yellow, and how bright the ground is made: a good deal more than the moon does. */
const COLOUR = new Vector3(1, 0.86, 0.64);
const POOL = 2;
/** From this far on it cannot keep the ground that bright any more. */
const TIRES = 62;
/** Radians below level: standing, creeping along, and at full speed. */
const DOWN = { parked: 0.26, slow: 0.86, fast: 0.23 };
/** Metres it is of any use. */
const FAR = 260;
/** With this much air left under a load it turns to that, to show what it is about to stand on. Metres. */
const SETS = [5, 12] as const;
/** From where the line is made fast on a load down to its middle. */
const MIDDLE = 0.8;

const p = vec3();
const q = quat();
const v = vec3();

/** The landing light of one helicopter. It is stabilised, and looks further ahead the faster you go. */
class LandingLight {
  readonly #stage: Stage;
  readonly #lamp: Lamp & { readonly beam: { readonly aim: Vector3 } };
  readonly #beam: Beam;
  readonly #away: () => void;
  readonly #floor = new Vector3();
  readonly #up = new Vector3(0, 1, 0);
  #level = 0;
  #down = DOWN.parked;
  #lead = 0;
  #long = 10;

  constructor(stage: Stage) {
    this.#stage = stage;
    this.#lamp = {
      ...{ at: new Vector3(), colour: new Vector3(), level: 0, reach: FAR, glow: 0.9 },
      beam: { aim: new Vector3(0, -0.4, -0.9), ...EDGE },
    };
    this.#beam = new Beam(stage);
    stage.scene.add(this.#beam.mesh);
    const off = stage.lamps.add(this.#lamp);
    this.#away = () => {
      off();
      stage.drop(this.#beam.mesh);
    };
  }

  /** How far it is to the ground, or to water, along the beam. */
  #reach(world: World): number {
    const ground = world.use(Ground);
    const { at, beam } = this.#lamp;
    let was = 0;
    let above = at.y - ground.top(at.x, at.z, at.y);
    for (let t = 3; t < FAR; t *= 1.35) {
      // A floor counts when the beam comes down on it, not when it goes by underneath.
      const h =
        at.y +
        beam.aim.y * t -
        ground.top(at.x + beam.aim.x * t, at.z + beam.aim.z * t, at.y + beam.aim.y * was);
      if (h <= 0) return lerp(was, t, above / Math.max(above - h, 1e-3));
      was = t;
      above = h;
    }
    return FAR;
  }

  frame(
    dt: number,
    world: World,
    on: boolean,
    c: CraftData,
    b: BodyData,
    { lamp: hangs, hook }: Airframe,
    alpha: number,
    power: number,
    tows: HangingData | undefined,
  ): void {
    // A thread of tungsten takes a moment to glow, and another to go dark.
    this.#level = on && !c.wrecked ? damp(this.#level, 1, 9, dt) : damp(this.#level, 0, 14, dt);
    const { at, colour, beam } = this.#lamp;
    this.#lamp.level = this.#level < 0.01 ? 0 : this.#level;
    if (this.#lamp.level === 0) {
      this.#beam.mesh.visible = false;
      return;
    }
    between(b, alpha, p, q);
    rotate3(v, q, hangs!);
    at.set(p.x + v.x, p.y + v.y, p.z + v.z);

    const { speed, landed, height } = c.read;
    const slow = lerp(DOWN.slow, DOWN.fast, smoothstep(1, 38, speed));
    let down = landed ? DOWN.parked : lerp(DOWN.parked, slow, smoothstep(0.3, 4, height));
    // It looks into a turn, as the pilot does.
    this.#lead = damp(this.#lead, clamp(-b.w.y * 0.55, -0.35, 0.35), 2.5, dt);
    rotate3(v, q, vec3(0, 0, -1));
    const heading = Math.atan2(v.x, -v.z) + this.#lead;
    if (tows && hook && !landed) {
      rotate3(v, q, hook);
      const ahead =
        (p.x + v.x + tows.off.x - at.x) * Math.sin(heading) -
        (p.z + v.z + tows.off.z - at.z) * Math.cos(heading);
      const below = at.y - (p.y + v.y + tows.off.y - MIDDLE);
      down = lerp(
        down,
        Math.atan2(below, ahead),
        (1 - smoothstep(...SETS, tows.low)) * (1 - smoothstep(4, 12, speed)),
      );
    }
    this.#down = damp(this.#down, down, 1.7, dt);
    rotate3(v, q, vec3(0, 0, -1));
    const low = this.#down - 0.3 * Math.asin(clamp(v.y, -1, 1));
    beam.aim
      .set(Math.sin(heading) * Math.cos(low), -Math.sin(low), -Math.cos(heading) * Math.cos(low))
      .normalize();

    this.#long = damp(this.#long, this.#reach(world), 7, dt);
    const d = Math.max(this.#long, 6);
    colour.copy(COLOUR).multiplyScalar((POOL * (d * d + BEAM_SOFT)) / (1 + (d / TIRES) ** 2));

    const ground = world.use(Ground);
    this.#floor.copy(at).addScaledVector(beam.aim, this.#long);
    ground.normal(v, this.#floor.x, this.#floor.z, this.#floor.y);
    this.#up.set(v.x, v.y, v.z);
    this.#floor.y = ground.top(this.#floor.x, this.#floor.z, this.#floor.y);
    const { position: eye } = this.#stage.camera;
    this.#beam.show(eye, at, beam.aim, colour, this.#level * power, this.#long, this.#floor, this.#up);
  }

  dispose(): void {
    this.#away();
  }
}

export default defineView({
  id: 'lights',
  order: 65,
  create({ stage }) {
    const shown = new Map<Entity, LandingLight>();
    return {
      frame({ dt, alpha, world }) {
        const seen = new Set<Entity>();
        for (const [e, c, b, l] of world.query(Craft, Body, Lights)) {
          const airframe = world.define(AIRFRAMES, c.airframe);
          if (!airframe.lamp) continue;
          seen.add(e);
          let s = shown.get(e);
          if (!s) shown.set(e, (s = new LandingLight(stage)));
          const power = stage.sky.light.lamps;
          s.frame(dt, world, l.on, c, b, airframe, alpha, power, world.get(e, Hanging));
        }
        for (const [e, s] of shown)
          if (!seen.has(e)) {
            s.dispose();
            shown.delete(e);
          }
      },
    };
  },
});
