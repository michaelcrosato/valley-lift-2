import {
  BufferAttribute,
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Vector3,
} from 'three';
import { clamp, lerp, smoothstep } from '#kernel/index.ts';
import { ORDER } from './order.ts';
import type { Stage } from './stage.ts';

/** A soft ball of dust, smoke or spray, from the moment it appears until it has thinned away. */
export interface Puff {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** How it is thrown, m/s. */
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  /** The air it is in, m/s. It takes on that speed. */
  readonly wx: number;
  readonly wy: number;
  readonly wz: number;
  /** How quickly it does, a second. */
  readonly drag: number;
  /** Metres across at first and in the end, and seconds it lasts. */
  readonly size: number;
  readonly grow: number;
  readonly life: number;
  /** Its own colour, and how solid it is at its thickest, 0 to 1. */
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly thick: number;
  /** Light of its own, for flames. */
  readonly glow?: number;
  /**
   * 1 is a hard speck such as a leaf or a drop, not a soft ball. 2 is a stalk of straw, 3 a wisp of several. 4 is a tongue
   * of flame, standing on its spot and half as high again as it is wide. It has its own colours. 5 is a sheet of water
   * thrown up from its spot: it stands `grow` metres high halfway through its life, and falls back.
   */
  readonly speck?: number;
  /** Extra pull upwards (or down, below 0), m/s2, fading as it thins. */
  readonly rise?: number;
  /**
   * 0 bursts open and then slows down, as dust under a rotor does. 1 widens evenly, as a plume in the wind does, and is
   * there as soon as it leaves the pipe.
   */
  readonly even?: number;
}

const VERTEX = /* glsl */ `
in vec3 position;
in vec4 aAt;      // place and size
in vec4 aColour;  // colour and how solid
in vec4 aLook;    // turn, seed, glow, speck
in float aLit;    // how much sun gets through the puffs in front of it
out vec2 vC;
out vec3 vP;
flat out vec4 vLook;
flat out vec4 vColour;
flat out vec2 vSunny;
flat out vec3 vLamp;
flat out vec3 vAcross;
flat out vec3 vUp;
void main() {
  vec3 to = uEye - aAt.xyz;
  float dist = length(to);
  vec3 f = to / dist;
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, across);
  bool stands = aLook.w > 3.5;
  // Water thrown up leans this way or that.
  float turn = aLook.w > 4.5 ? (aLook.y - 0.5) * 0.9 : stands ? 0.0 : aLook.x;
  float c = cos(turn), s = sin(turn);
  vec2 q = position.xy;
  vC = q;
  vAcross = across * c + up * s;
  vUp = up * c - across * s;
  // Specks are thin and tumble. Stalks are thinner still.
  float narrow = aLook.w > 4.5 ? 0.6 + 1.1 * fract(aLook.y * 7.0) : stands ? 1.6 : aLook.w > 2.5 ? 0.85 : aLook.w > 1.5 ? 0.05 : mix(1.0, 0.35 + 0.3 * abs(sin(aLook.x * 1.7)), aLook.w);
  vP = aAt.xyz + (vAcross * q.x + vUp * (stands ? q.y + 0.8 : q.y) * narrow) * aAt.w * 0.5;
  vLook = aLook;
  // Thins out when the eye is inside it.
  vColour = vec4(aColour.rgb, aColour.a * smoothstep(0.35, 1.1, dist / max(aAt.w, 1.5)));
  vSunny = vec2(farLight(aAt.xyz) * nearShadow(aAt.xyz, uSun), aLit);
  vLamp = lampsOn(aAt.xyz, f, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec2 vC;
in vec3 vP;
flat in vec4 vLook;
flat in vec4 vColour;
flat in vec2 vSunny;
flat in vec3 vLamp;
flat in vec3 vAcross;
flat in vec3 vUp;
// A tongue of flame: hot at the foot and in the middle, ragged and red where it goes out. The noise runs down past it.
vec4 flame(float much) {
  float t = vC.y * 0.5 + 0.5;
  vec2 at = vec2(vC.x * 0.1, t * 0.13 - uTime * 0.34) + vLook.y * vec2(13.1, 5.7);
  vec4 q = texture(uNoise, at), q2 = texture(uNoise, at * 2.7 + 0.31);
  float x = vC.x + ((q.r - 0.5) * 1.7 + (q2.g - 0.5) * 1.1) * t;
  float wide = 0.7 * smoothstep(-0.1, 0.22, t) * pow(1.0 - t, 0.7);
  float heat = sat((1.0 - abs(x) / max(wide, 0.02)) * 1.15 + (q2.b - 0.5) * 1.5 * t) * (1.0 - 0.45 * t) * much;
  vec3 c = mix(vec3(0.55, 0.05, 0.006), vec3(2.0, 0.55, 0.06), smoothstep(0.06, 0.4, heat));
  return vec4(mix(c, vec3(3.6, 2.2, 0.8), smoothstep(0.42, 0.85, heat)), smoothstep(0.02, 0.28, heat));
}
// A sheet of water: jets side by side, each as high as it likes, that come apart into drops toward the top.
float sheet() {
  float t = vC.y * 0.5 + 0.5;
  vec2 at = vec2(vC.x * 0.12, t * 0.05 + uTime * 0.04) + vLook.y * vec2(9.7, 3.3);
  vec4 q = texture(uNoise, at), q2 = texture(uNoise, at * vec2(2.1, 3.7) + 0.37);
  float reach = 0.44 + 0.95 * (q.g - 0.5) + 0.3 * (q2.r - 0.5);
  // Narrow at the foot, and no straight edge anywhere.
  float side = 1.0 - vC.x * vC.x * (1.9 - 0.8 * t);
  float body = smoothstep(reach + 0.34, reach - 0.2, t) * smoothstep(0.0, 0.7, side + (q2.g - 0.5) * 0.5);
  body *= smoothstep(1.0, 0.82, t) * smoothstep(0.0, 0.14, t + (q2.r - 0.5) * 0.14);
  return sat(body * mix(1.0, smoothstep(0.34, 0.68, q2.b) * 1.4, smoothstep(0.05, 0.7, t)));
}
void main() {
  float r2 = dot(vC, vC), dist = distance(vP, uEye);
  bool water = vLook.w > 4.5;
  if (vLook.w > 3.5 && !water) {
    vec4 f = flame(vColour.a), air = airBetween(gl_FragCoord.xy / uScreen, dist);
    if (f.a < 0.004) discard;
    // Mostly light: what is behind it shows through.
    o = vec4(f.rgb * f.a * air.a + air.rgb * f.a * 0.4, f.a * 0.4);
    return;
  }
  if (r2 > 1.0 && !water) discard;
  vec3 v = (uEye - vP) / dist;
  float alpha = vColour.a;
  vec3 n = normalize(vAcross * vC.x + vUp * vC.y + v * sqrt(max(1.0 - r2, 0.0)));
  float edge = 1.0;
  if (vLook.w > 0.5 && vLook.w < 1.5) {
    // No two leaves or lumps have the same outline.
    float a = atan(vC.y, vC.x);
    if (r2 > 0.62 + 0.38 * sin(a * 2.0 + vLook.y * 40.0) * sin(a * 3.0 + vLook.y * 90.0)) discard;
  }
  if (water) {
    alpha *= sheet();
    n = normalize(v + vUp * 0.7);
  } else if (vLook.w < 0.5) {
    vec4 q = texture(uNoise, vC * 0.145 + vec2(vLook.y, vLook.y * 1.7)), q2 = texture(uNoise, vC * 0.33 - vec2(vLook.y * 2.3, vLook.y));
    float lump = q.g * 0.62 + q2.b * 0.38;
    float ball = 1.0 - sqrt(r2);
    float body = smoothstep(0.0, 0.62, ball + (lump - 0.5) * 1.15 * smoothstep(0.0, 0.35, ball));
    alpha *= body;
    n = normalize(n + (vAcross * (q.r - 0.5) + vUp * (q2.r - 0.5)) * 1.1);
    // Fades into the ground instead of being cut by it.
    edge = sat((vP.y - landHeight(vP.xz)) * 1.6 + 0.12);
  } else if (vLook.w > 2.5) {
    // Bent stalks that hang together, never thinner than a pixel.
    float off = 1.0, thin = 0.021, wide = max(thin, 0.55 * length(vec2(dFdx(vC.x), dFdy(vC.x))));
    for (int i = 0; i < 9; i++) {
      vec3 h = hash32(vec2(vLook.y * 91.0 + float(i) * 7.3, float(i) * 3.1 + vLook.y * 17.0)) - 0.5;
      float a = h.x * 1.9, c = cos(a), s = sin(a);
      vec2 q = vC - h.yz * vec2(0.6, 0.9);
      float along = q.x * c + q.y * s;
      if (abs(along) < 0.6 + h.y * 0.3) off = min(off, abs(q.y * c - q.x * s + along * along * h.z * 1.4));
    }
    if (off > wide) discard;
    alpha *= min(1.0, 1.6 * thin / wide);
  }
  alpha *= edge;
  if (alpha < 0.003) discard;
  // Light goes through it: bright against the sun, darker on the far side and behind other puffs.
  float around = 0.26 + 0.74 * sat(dot(n, uSun) * 0.55 + 0.45), through = pow(sat(dot(-v, uSun)), 5.0) * 1.5 * (1.0 - alpha * 0.6);
  float lit = vSunny.y;
  vec3 c = vColour.rgb * (uSunLight * vSunny.x * (around * mix(0.12, 1.0, lit) + through * lit) + ambientAt(n) * mix(0.6, 1.1, lit));
  c += vColour.rgb * vLamp + vec3(1.0, 0.36, 0.07) * vLook.z;
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, dist);
  o = vec4((c * air.a + air.rgb) * alpha, alpha);
}
`;

const HOW_MANY = { low: 180, medium: 460, high: 900, ultra: 1400 } as const;

/** Numbers kept for each puff. */
const WIDE = 25;
/** Puffs shade each other on a grid across the sun: metres a cell, and cells a side before it repeats. */
const CELL = 1.5;
const CELLS = 128;
const wash = { x: 0, z: 0 };

/** All the dust, smoke and spray there is. Add puffs to it; it moves, sorts and draws them. */
export class Puffs {
  readonly max: number;
  readonly #stage: Stage;
  readonly #n: Float32Array;
  readonly #order: Uint16Array;
  readonly #far: Float32Array;
  /** How much smoke the sun has met in each cell so far. */
  readonly #met = new Float32Array(CELLS * CELLS);
  readonly #lit: Float32Array;
  readonly #at: InstancedBufferAttribute;
  readonly #colour: InstancedBufferAttribute;
  readonly #look: InstancedBufferAttribute;
  readonly #shade: InstancedBufferAttribute;
  readonly #geometry: InstancedBufferGeometry;
  readonly #mesh: Mesh;
  #count = 0;
  #seed = 1;
  /** Goes up each time everything is cleared, so that steady smoke knows to begin again. */
  round = 0;

  constructor(stage: Stage) {
    this.#stage = stage;
    this.max = HOW_MANY[stage.quality.id];
    this.#n = new Float32Array(this.max * WIDE);
    this.#order = new Uint16Array(this.max);
    this.#far = new Float32Array(this.max);
    this.#lit = new Float32Array(this.max);
    const g = (this.#geometry = new InstancedBufferGeometry());
    g.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const each = (n: number): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(this.max * n), n);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    g.setAttribute('aAt', (this.#at = each(4)));
    g.setAttribute('aColour', (this.#colour = each(4)));
    g.setAttribute('aLook', (this.#look = each(4)));
    g.setAttribute('aLit', (this.#shade = each(1)));
    g.instanceCount = 0;
    const material = stage.material({ name: 'puffs', vertex: VERTEX, fragment: FRAGMENT, transparent: true });
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    this.#mesh = new Mesh(g, material);
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = ORDER.puffs;
    this.#mesh.visible = false;
    stage.scene.add(this.#mesh);
    stage.before.add((dt) => this.#step(dt));
  }

  /** Random enough for smoke, and the same every time. Smoke never changes what happens in the game. */
  chance(): number {
    this.#seed = (Math.imul(this.#seed, 1103515245) + 12345) & 0x7fffffff;
    return this.#seed / 0x7fffffff;
  }

  /** `age` starts it partway through its life, for smoke that was rising before anyone looked. */
  add(p: Puff, age = 0): void {
    let i = this.#count;
    if (i >= this.max) {
      // Full: give up the one that has least left to show.
      let least = Infinity;
      i = 0;
      for (let k = 0; k < this.max; k += 3) {
        const left = 1 - this.#n[k * WIDE + 12]! / this.#n[k * WIDE + 13]!;
        if (left < least) {
          least = left;
          i = k;
        }
      }
    } else this.#count++;
    const turn = this.chance() * 6.283;
    this.#n.set(
      [
        ...[p.x, p.y, p.z, p.vx, p.vy, p.vz, p.wx, p.wy, p.wz, p.drag, p.size, p.grow, 0, p.life],
        ...[p.r, p.g, p.b, p.thick, turn, (this.chance() - 0.5) * (p.speck ? 9 : 0.7), this.chance()],
        ...[p.glow ?? 0, p.speck ?? 0, p.rise ?? 0, p.even ?? 0],
      ],
      i * WIDE,
    );
    for (let left = age; left > 0; left -= 0.25) this.#move(i * WIDE, Math.min(left, 0.25));
  }

  /** Takes them all away. */
  clear(): void {
    this.#count = 0;
    this.round++;
  }

  #move(o: number, dt: number): void {
    const n = this.#n;
    const age = (n[o + 12]! += dt);
    const k = 1 - Math.exp(-n[o + 9]! * dt);
    this.#stage.wash(wash, n[o]!, n[o + 1]!, n[o + 2]!);
    n[o + 3]! += (n[o + 6]! + wash.x - n[o + 3]!) * k;
    n[o + 4]! += (n[o + 7]! - n[o + 4]!) * k + n[o + 23]! * (1 - age / n[o + 13]!) * dt;
    n[o + 5]! += (n[o + 8]! + wash.z - n[o + 5]!) * k;
    n[o]! += n[o + 3]! * dt;
    n[o + 1]! += n[o + 4]! * dt;
    n[o + 2]! += n[o + 5]! * dt;
    n[o + 18]! += n[o + 19]! * dt;
  }

  /** Metres across, now. */
  #size(o: number): number {
    const n = this.#n;
    const t = n[o + 12]! / n[o + 13]!;
    // Thrown up, it slows down, stops and falls.
    if (n[o + 22] === 5) return n[o + 10]! + n[o + 11]! * 4 * t * (1 - t);
    const burst = 1 - (1 - t) * (1 - t);
    return n[o + 10]! + (n[o + 11]! - n[o + 10]!) * (burst + (t - burst) * n[o + 24]!);
  }

  /** How solid it is, now. It comes in quickly and thins out slowly. */
  #solid(o: number): number {
    const n = this.#n;
    const life = n[o + 13]!;
    const t = n[o + 12]! / life;
    const comes = lerp(0.12, Math.min(0.12, 0.1 / life), n[o + 24]!);
    const shown =
      n[o + 22]! > 0.5
        ? smoothstep(1, 0.75, t)
        : smoothstep(0, comes, t) * clamp((1 - t) * 1.25, 0, 1) ** 1.4;
    return n[o + 17]! * shown;
  }

  /**
   * Finds out how much sun reaches each puff through the others. Starting with the one nearest the sun, each reads what
   * the sun has met on its way so far and then adds itself.
   */
  #shadeEachOther(order: Uint16Array): void {
    const n = this.#n;
    const met = this.#met.fill(0);
    const { x: sx, y: sy, z: sz } = this.#stage.uniforms.uSun!.value as Vector3;
    // Two directions across the sun: one level, one up.
    const flat = Math.hypot(sx, sz) || 1;
    const ax = sz / flat;
    const az = -sx / flat;
    const bx = -sy * az;
    const by = sx * az - sz * ax;
    const bz = sy * ax;
    for (let i = 0; i < order.length; i++) {
      const o = i * WIDE;
      order[i] = i;
      this.#far[i] = n[o]! * sx + n[o + 1]! * sy + n[o + 2]! * sz;
    }
    order.sort((a, b) => this.#far[b]! - this.#far[a]!);
    for (const i of order) {
      const o = i * WIDE;
      const size = this.#size(o) / CELL;
      const r = size * 0.42;
      const u = (n[o]! * ax + n[o + 2]! * az) / CELL;
      const v = (n[o]! * bx + n[o + 1]! * by + n[o + 2]! * bz) / CELL;
      // A puff smaller than a cell covers only part of it. A speck hardly any.
      const adds = this.#solid(o) * Math.min(1, size * size) * (n[o + 22]! > 0.5 ? 0.1 : 1);
      let seen = 0;
      let cells = 0;
      for (let y = Math.floor(v - r); y <= Math.floor(v + r); y++)
        for (let x = Math.floor(u - r); x <= Math.floor(u + r); x++) {
          const at = (y & (CELLS - 1)) * CELLS + (x & (CELLS - 1));
          seen += met[at]!;
          met[at]! += adds;
          cells++;
        }
      // Pale smoke scatters light more than it swallows it, so this falls off slowly.
      this.#lit[i] = 1 / (1 + (0.75 * seen) / cells);
    }
  }

  #step(dt: number): void {
    const n = this.#n;
    const eye = this.#stage.camera.position;
    for (let i = 0; i < this.#count; i++) {
      const o = i * WIDE;
      this.#move(o, dt);
      if (n[o + 12]! < n[o + 13]!) continue;
      // Gone: the last one takes its place.
      this.#count--;
      n.copyWithin(o, this.#count * WIDE, (this.#count + 1) * WIDE);
      i--;
    }
    const count = this.#count;
    this.#mesh.visible = count > 0;
    this.#geometry.instanceCount = count;
    if (count === 0) return;

    const order = this.#order.subarray(0, count);
    this.#shadeEachOther(order);
    // Far ones first, so near ones cover them.
    for (let i = 0; i < count; i++) {
      const o = i * WIDE;
      order[i] = i;
      this.#far[i] = (n[o]! - eye.x) ** 2 + (n[o + 1]! - eye.y) ** 2 + (n[o + 2]! - eye.z) ** 2;
    }
    order.sort((a, b) => this.#far[b]! - this.#far[a]!);
    const at = this.#at.array as Float32Array;
    const colour = this.#colour.array as Float32Array;
    const look = this.#look.array as Float32Array;
    const shade = this.#shade.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const o = order[i]! * WIDE;
      const t = n[o + 12]! / n[o + 13]!;
      const j = i * 4;
      at[j] = n[o]!;
      at[j + 1] = n[o + 1]!;
      at[j + 2] = n[o + 2]!;
      at[j + 3] = this.#size(o);
      colour[j] = n[o + 14]!;
      colour[j + 1] = n[o + 15]!;
      colour[j + 2] = n[o + 16]!;
      colour[j + 3] = this.#solid(o);
      shade[i] = this.#lit[order[i]!]!;
      look[j] = n[o + 18]!;
      look[j + 1] = n[o + 20]!;
      look[j + 2] = n[o + 21]! * (1 - t) ** 2;
      look[j + 3] = n[o + 22]!;
    }
    for (const a of [this.#at, this.#colour, this.#look, this.#shade]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

const made = new WeakMap<Stage, Puffs>();

/** The one pool of puffs for this picture. */
export const puffsFor = (stage: Stage): Puffs => {
  let p = made.get(stage);
  if (!p) made.set(stage, (p = new Puffs(stage)));
  return p;
};

/** Smoke that keeps coming from one spot: a chimney, a fire, a signal pot. */
export class Plume {
  readonly #puffs: Puffs;
  readonly #rate: number;
  readonly #reach: number;
  readonly #life: number;
  readonly #make: (chance: () => number) => Puff;
  #owed = 0;
  /** The round in which it was lit, or -1. */
  #lit = -1;

  /** `rate` puffs a second, `life` the longest any of them lasts, `reach` how far away it is still worth drawing. */
  constructor(
    puffs: Puffs,
    o: { rate: number; life: number; reach: number; make: (chance: () => number) => Puff },
  ) {
    this.#puffs = puffs;
    this.#rate = o.rate * Math.min(1, puffs.max / 700);
    this.#life = o.life;
    this.#reach = o.reach;
    this.#make = o.make;
  }

  /** `burns` is false while there is nothing to come from it. Then it begins with its first puff, and not in the middle. */
  frame(dt: number, away: number, burns = true): void {
    if (!burns) {
      this.#lit = this.#puffs.round;
      return;
    }
    if (away > this.#reach) {
      this.#lit = -1;
      return;
    }
    const chance = (): number => this.#puffs.chance();
    if (this.#lit !== this.#puffs.round) {
      // It was burning all along.
      this.#lit = this.#puffs.round;
      const n = Math.floor(this.#life * this.#rate);
      for (let i = 0; i < n; i++) this.#puffs.add(this.#make(chance), ((n - i) / n) * this.#life * 0.98);
    }
    this.#owed += dt * this.#rate;
    for (; this.#owed >= 1; this.#owed--) this.#puffs.add(this.#make(chance), chance() * dt);
  }
}

/** A tongue of flame about `size` metres wide, standing on (x, y, z). */
export const flame = (
  chance: () => number,
  from: { readonly x: number; readonly y: number; readonly z: number },
  wind: { readonly x: number; readonly z: number },
  size: number,
): Puff => ({
  ...{ x: from.x, y: from.y, z: from.z },
  ...{ vx: wind.x * 0.05, vy: 0.5 + 0.5 * chance(), vz: wind.z * 0.05 },
  ...{ wx: wind.x * 0.14, wy: 0.8, wz: wind.z * 0.14, drag: 1.2 },
  ...{ size, grow: size * 1.35, life: 0.45 + 0.5 * chance() },
  ...{ r: 0, g: 0, b: 0, thick: 1, speck: 4 },
});

/** Ordinary smoke rising from (x, y, z) in a wind. `warm` is how fast it climbs, `size` how wide it gets. */
export const smoke = (
  chance: () => number,
  from: { readonly x: number; readonly y: number; readonly z: number },
  wind: { readonly x: number; readonly y: number; readonly z: number },
  o: { warm: number; size: number; life: number; thick: number; colour: readonly [number, number, number] },
): Puff => {
  const shade = 0.85 + chance() * 0.3;
  return {
    x: from.x + (chance() - 0.5) * 0.15,
    y: from.y,
    z: from.z + (chance() - 0.5) * 0.15,
    vx: (chance() - 0.5) * 0.4,
    vy: o.warm * (0.8 + chance() * 0.5),
    vz: (chance() - 0.5) * 0.4,
    // Slower near the ground, and never quite straight.
    wx: wind.x * (0.75 + chance() * 0.35) + (chance() - 0.5) * 0.5,
    wy: wind.y * 0.6 + o.warm * 0.35 * chance(),
    wz: wind.z * (0.75 + chance() * 0.35) + (chance() - 0.5) * 0.5,
    drag: 0.45,
    size: o.size * 0.09,
    grow: o.size * (0.7 + chance() * 0.6),
    life: o.life * (0.6 + chance() * 0.4),
    r: o.colour[0] * shade,
    g: o.colour[1] * shade,
    b: o.colour[2] * shade,
    thick: o.thick * (0.6 + chance() * 0.4),
    rise: o.warm * 0.12,
    even: 0.75,
  };
};
