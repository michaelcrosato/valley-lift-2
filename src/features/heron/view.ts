import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  Vector2,
  Vector3,
  Vector4,
  type RawShaderMaterial,
} from 'three';
import { clamp, damp, lerp, quat, smoothstep, TAU, vec3, type Entity, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { AIRFRAMES, Craft, Pilot, type CraftData, doorOpen } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { unlit } from '#features/lights/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView, type Frame } from '#view/feature.ts';
import type { Lamp } from '#view/lamps.ts';
import { ORDER } from '#view/order.ts';
import { puffsFor } from '#view/puffs.ts';
import { solidsFor, type Built } from '#view/solid.ts';
import { Coats, COATS } from './api.ts';
import { HERON } from './numbers.ts';
import { Broken, Pieces } from './view/broken.ts';

/**
 * Turning blades, smeared the way an eye or a camera sees them: at each spot, how much of the last moment a blade was
 * there. At low speed the smear is narrower than a blade and the real blades are shown instead.
 */
const BLUR_VERTEX = /* glsl */ `
in vec3 position;
uniform float uCone;
out vec3 vP;
out vec3 vQ;
void main() {
  vQ = position;
  vP = (modelMatrix * vec4(position + vec3(0.0, uCone * length(position.xz), 0.0), 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;
const BLUR_FRAGMENT = /* glsl */ `
in vec3 vP;
in vec3 vQ;
uniform vec4 uBlade;   // angle, smear in radians, how many, strength
uniform vec4 uSpan;    // root, tip, chord. 1: the marks are yellow at the tip only. 2: no marks
void main() {
  float r = length(vQ.xz);
  if (r > uSpan.y || r < uSpan.x) discard;
  float step_ = 6.28318530718 / uBlade.z, half_ = 0.5 * uSpan.z / r, arc = uBlade.y;
  // Angle behind the nearest blade ahead, in the direction of turning.
  float a = mod(atan(-vQ.x, -vQ.z) - uBlade.x, step_);
  a = a > step_ * 0.5 ? a - step_ : a;
  // A blade half_ wide swept over an arc covers this spot for this share of the time.
  float lo = max(a - half_, -arc * 0.5), hi = min(a + half_, arc * 0.5);
  float cover = sat((hi - lo) / arc);
  // Never quite steady: the next arcs overlap a little.
  cover = mix(cover, uBlade.z * 2.0 * half_ / 6.2831853, 0.5);
  // An eye makes more of it than a stopwatch would.
  cover = 1.0 - pow(1.0 - cover, 2.4);
  cover *= smoothstep(uSpan.y, uSpan.y - 0.06, r) * smoothstep(uSpan.x, uSpan.x + 0.1, r) * uBlade.w;
  float t = r / uSpan.y;
  vec3 paint = uSpan.w > 1.5 ? vec3(0.030, 0.032, 0.028) : t > 0.93 ? vec3(0.66, 0.36, 0.025) : (t > 0.885 && uSpan.w < 0.5 ? vec3(0.62, 0.60, 0.52) : vec3(0.030, 0.032, 0.028));
  float dist = distance(vP, uEye);
  vec3 v = (uEye - vP) / dist, n = normalize(cross(dFdx(vP), dFdy(vP)));
  if (dot(n, v) < 0.0) n = -n;
  float sun = farLight(vP);
  vec3 h = normalize(v + uSun);
  // Many small angles of blade at once make one broad, soft shine.
  float shine = pow(sat(dot(n, h)), 42.0) * 1.5 + pow(1.0 - sat(dot(n, v)), 5.0) * 0.4;
  vec3 c = paint * (uSunLight * sun * sat(dot(n, uSun)) + ambientAt(n)) + (uSunLight * sun * 0.4 + skyAt(reflect(-v, n)) * 0.3) * shine * 0.22;
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, dist);
  o = vec4((c * air.a + air.rgb) * cover, cover);
}
`;

const ring = (inner: number, outer: number, sides: number): BufferGeometry => {
  const p: number[] = [];
  const index: number[] = [];
  const rows = 4;
  for (let i = 0; i <= rows; i++)
    for (let k = 0; k <= sides; k++) {
      const r = lerp(inner, outer, i / rows);
      const a = (k / sides) * TAU;
      p.push(-Math.sin(a) * r, 0, -Math.cos(a) * r);
      if (i < rows && k < sides) {
        const q = i * (sides + 1) + k;
        index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(index);
  return g;
};

/**
 * Lamps so that others see it: red on the left, green on the right, white behind, and two that flash, on the fin and
 * under the belly. Where they are, their light, and how wide they glow.
 */
const MARKS = [
  [-1.22, -0.62, 0.8, 1.6, 0.13, 0.06],
  [1.22, -0.62, 0.8, 0.12, 1.3, 0.34],
  [0, 0.5, 8.46, 1.2, 1.1, 0.9],
] as const;
const FLASHES = [
  [0, 2.16, 8.55],
  [0, -1.24, -0.75],
] as const;
const FLASH = new Vector3(9, 0.8, 0.3);
/** The lamp over the seats, for whoever is loading. */
const CABIN = { at: [0, 0.12, -0.35], light: new Vector3(0.62, 0.44, 0.21) } as const;

/** Paint keeps for so many hours of the clock before anybody can see that it wears off, and has done so after so many. */
const KEEPS = 8;
const WORN = 150;
/** Never all of it: it was good paint. */
const MOST = 0.85;

/** The paint on one of them, for its shaders: see `coated` in src/view/solid.ts. */
interface Livery {
  readonly uCoat: { readonly value: readonly Vector4[] };
  readonly uReach: { readonly value: readonly Vector2[] };
}

interface Shown {
  readonly model: Built;
  readonly broken: Broken;
  readonly livery: Livery;
  /** The two that flash, and the one in the cabin. */
  readonly flashes: readonly Lamp[];
  readonly cabin: Lamp;
  readonly rotorBlur: Mesh;
  readonly tailBlur: Mesh;
  readonly rotorBlade: { value: Vector4 };
  readonly rotorSpan: Vector4;
  readonly tailBlade: { value: Vector4 };
  readonly cone: { value: number };
  readonly doors: { left: number; right: number };
  /** Puffs still to come, of exhaust and of burning oil. */
  smoke: number;
  oil: number;
}

/** All of it but the blades, with everybody and everything aboard. */
const HULL = new Box3(new Vector3(-1.55, -1.8, -4.55), new Vector3(1.55, 2.3, 9.6));

const at = vec3();
const facing = quat();
const lean = new Quaternion();
const spin = new Quaternion();
const axis = new Vector3();
const a = new Vector3();
const back = new Vector3();
const air = vec3();
const paint = new Color();

export default defineView({
  id: 'heron',
  order: 60,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file, remains, colour, shape] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('heron/heron.glb'),
      assets.model('places/wreck.glb'),
      assets.texture('heron/hull-colour.avif', true, stage.quality.anisotropy),
      assets.texture('heron/hull-shape.avif', false, stage.quality.anisotropy),
    ]);
    const disc = ring(0.7, HERON.rotor.radius, 72);
    const small = ring(0.12, 1.3, 40);

    const blur = (span: Vector4, uBlade: object, uCone: object) => {
      const m: RawShaderMaterial = stage.material({
        name: 'rotor blur',
        vertex: BLUR_VERTEX,
        fragment: BLUR_FRAGMENT,
        side: DoubleSide,
        transparent: true,
        uniforms: {
          uBlade: uBlade as { value: unknown },
          uCone: uCone as { value: unknown },
          uSpan: { value: span },
        },
      });
      m.blending = CustomBlending;
      m.blendSrc = OneFactor;
      m.blendDst = OneMinusSrcAlphaFactor;
      return m;
    };

    const make = (e: Entity): Shown => {
      const livery: Livery = {
        uCoat: { value: Array.from({ length: COATS }, () => new Vector4()) },
        uReach: { value: Array.from({ length: COATS }, () => new Vector2()) },
      };
      const broken = new Broken(
        (own) =>
          solids.build(file, {
            skin: { colour, shape },
            reach: { near: true },
            // Its lamps go out with it.
            uniforms: {
              ...own,
              ...livery,
              uGlow: {
                get value() {
                  return broken.lit * solids.glow.value;
                },
              },
            },
          }),
        solids,
        remains,
      );
      const { model } = broken;
      const rotorBlade = { value: new Vector4(0, 1, 4, 1) };
      const tailBlade = { value: new Vector4(0, 1, 2, 1) };
      const cone = { value: 0 };
      const rotorSpan = new Vector4(0.8, HERON.rotor.radius, 0.42, 0);
      const rotorBlur = new Mesh(disc, blur(rotorSpan, rotorBlade, cone));
      const tailBlur = new Mesh(small, blur(new Vector4(0.14, 1.3, 0.2, 1), tailBlade, { value: 0 }));
      rotorBlur.renderOrder = ORDER.rotor;
      tailBlur.renderOrder = ORDER.tailRotor;
      // They go out with it, and when the pilot would rather not be seen.
      const when = (): boolean => broken.lit > 0 && !unlit(ctx.sim.world, e);
      for (const [x, y, z, ...light] of MARKS)
        stage.lamps.hang(model.root, [x, y, z], {
          colour: new Vector3(...light),
          level: 1,
          reach: 0,
          glow: 0.34,
          when,
        });
      const flashes = FLASHES.map((at, i) =>
        stage.lamps.hang(model.root, at, {
          ...{ colour: FLASH, level: 0, flashes: true, glow: 0.75, byDay: 0.22, when },
          // The one on the fin has nothing around it that it could light.
          reach: i === 0 ? 0 : 15,
        }),
      );
      const cabin = stage.lamps.hang(model.root, CABIN.at, {
        colour: CABIN.light,
        level: 0,
        reach: 5,
        glow: 0,
        when: () => broken.lit > 0,
      });
      model.root.add(rotorBlur, tailBlur);
      stage.scene.add(model.root);
      return {
        model,
        broken,
        livery,
        flashes,
        cabin,
        rotorBlur,
        tailBlur,
        rotorBlade,
        rotorSpan,
        tailBlade,
        cone,
        doors: { left: 0, right: 0 },
        smoke: 0,
        oil: 0,
      };
    };

    const shown = new Map<Entity, Shown>();
    const puffs = puffsFor(stage);
    const pieces = new Pieces(stage, solids, remains);
    const chance = (): number => puffs.chance();

    /** Whatever somebody has painted over it. */
    const coat = ({ livery }: Shown, e: Entity, world: World): void => {
      const list = world.get(e, Coats)?.list;
      for (let i = 0; i < COATS; i++) {
        const c = list?.[i];
        livery.uReach.value[i]!.set(c?.left ?? 0, c?.right ?? 0);
        if (!c) continue;
        paint.set(c.colour);
        const worn = MOST * smoothstep(KEEPS, WORN, hoursAt(world) - c.since);
        livery.uCoat.value[i]!.set(paint.r, paint.g, paint.b, worn);
      }
    };

    /** A cold turbine coughs white and grey as it lights. After that only a haze when it works hard. */
    const exhaust = (s: Shown, c: CraftData, b: BodyData, f: Frame): void => {
      const lighting =
        c.engine === 'starting' ? smoothstep(0.8, 1.8, c.since) * smoothstep(8.5, 3, c.since) : 0;
      const working = c.engine === 'running' ? 0.1 + 0.5 * smoothstep(0.8, 1.1, c.read.torque) : 0;
      s.smoke += f.dt * (lighting * 26 + working * 14) * (puffs.max / 900);
      for (; s.smoke > 1; s.smoke--) {
        a.set(0, 1.42, 2.95).applyQuaternion(s.model.root.quaternion).add(s.model.root.position);
        back.set(0, 0.75, 1).applyQuaternion(s.model.root.quaternion);
        const push = 2.5 + 4 * working + puffs.chance();
        const grey = lighting > 0.1 ? 0.24 + puffs.chance() * 0.14 : 0.09;
        puffs.add({
          ...{ x: a.x, y: a.y, z: a.z, wx: 0, wy: 0.4, wz: 0, drag: 1.4 },
          ...{ vx: b.v.x + back.x * push, vy: b.v.y + back.y * push, vz: b.v.z + back.z * push },
          ...{
            size: 0.35,
            grow: 2.6 + puffs.chance() * 1.5,
            life: lighting > 0.1 ? 1.6 + puffs.chance() * 1.6 : 0.7,
          },
          ...{ r: grey, g: grey, b: grey * 1.03, thick: lighting > 0.1 ? 0.06 + 0.13 * lighting : 0.05 },
          rise: 0.8,
        });
      }
    };

    /** Oil that gets where it should not. The worse it is broken, the blacker the line it draws. */
    const oil = (s: Shown, c: CraftData, b: BodyData, f: Frame): void => {
      const much = c.wrecked || c.rotor.speed < 4 ? 0 : smoothstep(0.52, 0.12, c.condition);
      // Fast, the puffs are further apart: bigger ones close the line.
      const speed = Math.hypot(b.v.x, b.v.y, b.v.z);
      s.oil += f.dt * much * (18 + speed * 0.5) * Math.sqrt(puffs.max / 900);
      if (s.oil < 1) return;
      windAt(air, f.world, b.p);
      const { quaternion, position } = s.model.root;
      for (; s.oil > 1; s.oil--) {
        // Spread over the way it came since the last picture.
        const ago = puffs.chance() * f.dt;
        a.set(0.1 * (puffs.chance() - 0.5), 1.36, 2.7)
          .applyQuaternion(quaternion)
          .add(position);
        back.set(0, 0.5, 1).applyQuaternion(quaternion);
        const push = 2 + 3 * puffs.chance();
        const soot = 0.035 + 0.045 * puffs.chance();
        puffs.add({
          ...{ x: a.x - b.v.x * ago, y: a.y - b.v.y * ago, z: a.z - b.v.z * ago },
          ...{
            vx: b.v.x * 0.9 + back.x * push,
            vy: b.v.y * 0.9 + back.y * push,
            vz: b.v.z * 0.9 + back.z * push,
          },
          ...{ wx: air.x, wy: air.y + 0.5, wz: air.z, drag: 2.6 },
          ...{
            size: 0.42 + speed * 0.012,
            grow: 2.6 + puffs.chance() * 2.4,
            life: 2.2 + 2.6 * puffs.chance(),
          },
          ...{ r: soot, g: soot, b: soot * 1.06, thick: (0.14 + 0.5 * much) * (0.7 + 0.6 * puffs.chance()) },
          ...{ rise: 0.7, even: 1 },
        });
      }
    };

    const pose = (s: Shown, c: CraftData, b: BodyData, f: Frame): void => {
      const { root } = s.model;
      between(b, f.alpha, at, facing);
      root.position.copy(at);
      root.quaternion.copy(facing);

      // Skids stay on the ground while the body sinks onto them.
      const sink = c.skids.reduce((n, p) => n + Math.max(0, p.sink), 0) / c.skids.length;
      const left = (c.skids[0]!.sink + c.skids[4]!.sink - c.skids[1]!.sink - c.skids[5]!.sink) / 2;
      const skids = s.model.part('skids');
      // On a wreck they have folded up against its belly.
      skids.position.y = Math.min(sink, c.wrecked ? 0.6 : 0.12);
      skids.rotation.z = clamp(-left / 2.3, c.wrecked ? -0.16 : -0.05, c.wrecked ? 0.16 : 0.05);

      const speed = c.rotor.speed;
      const share = speed / HERON.rotor.speed;
      // The disc leans with the stick, and its blades lift into a cone under load. Empty it is nearly flat, and with more
      // aboard than it should have the tips stand three quarters of a metre above the hub.
      axis.set(-c.rotor.forward - HERON.rotor.mastTilt, 0, -c.rotor.right);
      const angle = axis.length();
      if (angle > 1e-5) lean.setFromAxisAngle(axis.divideScalar(angle), angle);
      else lean.identity();
      const coning = clamp(0.022 + (c.rotor.thrust - 27000) * 4.4e-6, 0, 0.125) * smoothstep(0.3, 0.8, share);
      s.cone.value = coning - (1 - smoothstep(0.05, 0.5, share)) * 0.018;

      const rotor = s.model.part('rotor');
      rotor.quaternion.copy(lean).multiply(spin.setFromAxisAngle(a.set(0, 1, 0), c.rotor.angle));
      // Real blades below a walking pace of turning, smeared ones above, both for a moment in between.
      const smear = Math.max(speed * clamp(f.dt * 0.6, 0.006, 0.02), 0.002);
      const soft = smoothstep(1.6, 4.2, speed);
      const blades = s.model.part('blades');
      blades.visible = soft < 0.98 && !c.wrecked;
      s.rotorSpan.y = c.wrecked ? 3.1 : HERON.rotor.radius;
      s.rotorSpan.w = c.wrecked ? 2 : 0;
      s.rotorBlur.visible = soft > 0.02;
      s.rotorBlur.position.copy(rotor.position);
      s.rotorBlur.quaternion.copy(lean);
      s.rotorBlade.value.set(c.rotor.angle % (TAU / 4), smear, 4, soft);

      const tail = s.model.part('tail-rotor');
      const tailSpeed = speed * HERON.tail.gearing;
      tail.quaternion.setFromAxisAngle(a.set(1, 0, 0), c.tail.angle);
      const tailSoft = smoothstep(4, 12, tailSpeed);
      s.model.part('tail-blades').visible = tailSoft < 0.98;
      s.tailBlur.visible = tailSoft > 0.02;
      s.tailBlur.position.copy(tail.position);
      s.tailBlur.rotation.set(0, 0, Math.PI / 2);
      s.tailBlade.value.set(-c.tail.angle % Math.PI, Math.max(0.02, tailSpeed * 0.012), 2, tailSoft);

      // A cabin door comes out a hand's width and slides back along its rail.
      for (const [side, way] of [
        ['left', -1],
        ['right', 1],
      ] as const) {
        const d = (s.doors[side] = damp(s.doors[side], doorOpen(c, way) ? 1 : 0, 2.6, f.dt));
        const slide = smoothstep(0, 1, d);
        s.model
          .part(`door-${side}`)
          .position.set(way * 0.075 * smoothstep(0, 0.12, d), 0.012 * slide, 1.92 * slide);
      }

      const beat = (f.time * 0.9) % 1;
      const powered = c.engine !== 'off';
      s.flashes.forEach((lamp, i) => {
        lamp.level = powered ? Math.exp(-(((beat - 0.1 - 0.5 * i) / 0.05) ** 2)) : 0;
      });
      s.cabin.level = Math.max(s.doors.left, s.doors.right);
    };

    return {
      reset() {
        pieces.clear();
        for (const s of shown.values()) s.broken.forget();
      },
      event(e) {
        if (e.type !== 'flight:crash' && e.type !== 'flight:impact') return;
        const { world } = ctx.sim;
        const s = shown.get(e.data.craft);
        const c = world.get(e.data.craft, Craft);
        const b = world.get(e.data.craft, Body);
        if (!s || !c || !b) return;
        if (e.type === 'flight:crash') s.broken.shatter(c, b, pieces, chance);
        else s.broken.strike(e.data.speed, b, pieces, chance);
      },
      frame(f) {
        const seen = new Set<Entity>();
        const ground = f.world.use(Ground);
        for (const [e, c, b] of f.world.query(Craft, Body)) {
          if (c.airframe !== 'heron') continue;
          seen.add(e);
          let s = shown.get(e);
          if (!s) shown.set(e, (s = make(e)));
          pose(s, c, b, f);
          coat(s, e, f.world);
          if (s.broken.frame(c, ground, f.dt)) pieces.clear();
          exhaust(s, c, b, f);
          oil(s, c, b, f);
          if (f.world.state(Pilot).craft !== e) continue;
          // Tell the ground, the grass and the water where the rotor is.
          const { root } = s.model;
          const air = f.world.define(AIRFRAMES, c.airframe);
          a.set(air.rotor.hub.x, air.rotor.hub.y, air.rotor.hub.z)
            .applyQuaternion(root.quaternion)
            .add(root.position);
          (stage.uniforms.uWash!.value as Vector4).set(a.x, a.z, a.y, c.read.blow);
          a.set(0, -0.25, -2.4).applyQuaternion(root.quaternion).add(root.position);
          (stage.uniforms.uHullA!.value as Vector4).set(a.x, a.y, a.z, 1.3);
          a.set(0, -0.15, 1.6).applyQuaternion(root.quaternion).add(root.position);
          (stage.uniforms.uHullB!.value as Vector4).set(a.x, a.y, a.z, 0.8);
          stage.riding = { of: root, box: HULL };
        }
        for (const [e, s] of shown)
          if (!seen.has(e)) {
            stage.drop(s.model.root);
            shown.delete(e);
          }
        pieces.frame(f.dt, (x, z, y) => ground.height(x, z, y));
      },
    };
  },
});
