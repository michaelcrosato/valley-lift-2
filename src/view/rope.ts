import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from 'three';
import { clamp01, lerp, smoothstep, vec3, type Vec3 } from '#kernel/index.ts';
import { ORDER } from './order.ts';
import type { Stage } from './stage.ts';

/** How high it is under a spot that is this high itself. */
export type Floor = (x: number, z: number, y: number) => number;

/** Points along a rope, and pieces drawn between two of them. */
const POINTS = 28;
const PIECES = 3;
/** Half as thick as it is, metres. */
const THICK = 0.014;
const STEP = 1 / 120;
/** How often in a step its pieces are pulled back to their length. */
const PULLS = 14;
/** A rope does not fold like a sheet of paper: a point and the one after the next stay so far apart, in lengths of a piece. */
const BENDS = 1.25;
/** How much of its speed is left after a second in the air, and on the ground. */
const AIR = 0.45;
const GRASS = 0.0004;

const VERTEX = /* glsl */ `
in vec3 position; // how far along, and which side of it
uniform vec3 uRope[${POINTS}];
#ifndef CASTS
out vec3 vP;
out vec3 vAlong;
out float vSide;
out float vWay;
out float vSunny;
out float vCover;
#endif
vec3 point(int i) { return uRope[clamp(i, 0, ${POINTS - 1})]; }
void main() {
  float t = min(position.x, ${(POINTS - 1).toFixed(1)} - 1e-3);
  int i = int(t);
  float f = t - float(i);
  vec3 a = point(i - 1), b = point(i), c = point(i + 1), d = point(i + 2);
  vec3 k = 2.0 * a - 5.0 * b + 4.0 * c - d, l = 3.0 * (b - c) + d - a;
  vec3 p = b + 0.5 * f * (c - a + f * (k + f * l));
  vec3 along = normalize(c - a + f * (2.0 * k + 3.0 * f * l) + vec3(1e-6));
  #ifdef CASTS
  p += normalize(cross(along, uSun) + vec3(1e-6)) * position.y * ${(THICK * 1.1).toFixed(4)};
  #else
  vec3 to = uEye - p;
  float dist = length(to), pixel = 2.0 * dist / (projectionMatrix[1][1] * uScreen.y);
  // Never thinner than a pixel and a bit, or it would break up into dots. Then it is only thinner to look at.
  float wide = max(${THICK.toFixed(4)}, 1.05 * pixel);
  vCover = clamp(${THICK.toFixed(4)} / wide * 1.6, 0.0, 1.0);
  p += normalize(cross(along, to)) * position.y * wide;
  vP = p;
  vAlong = along;
  vSide = position.y;
  vWay = position.x;
  vSunny = farLight(p) * nearShadow(p, uSun);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uLong;
in vec3 vP;
in vec3 vAlong;
in float vSide;
in float vWay;
in float vSunny;
in float vCover;
void main() {
  float dist = distance(vP, uEye), edge = fwidth(vSide);
  float alpha = smoothstep(1.0, 1.0 - min(edge * 1.6, 0.9), abs(vSide)) * vCover;
  if (alpha < 0.004) discard;
  vec3 v = (uEye - vP) / dist, t = normalize(vAlong), side = normalize(cross(t, v));
  float s = clamp(vSide, -1.0, 1.0);
  // Three strands laid round each other. From further off than a few metres that is only a colour.
  float close = smoothstep(9.0, 3.0, dist), lay = fract(vWay * uLong / 0.052 + s * 0.42);
  float strand = 1.0 - pow(abs(lay * 2.0 - 1.0), 3.0);
  vec3 n = normalize(side * (s + (lay - 0.5) * 0.7 * close) + v * sqrt(max(1.0 - s * s, 0.05)));
  vec3 colour = vec3(0.47, 0.37, 0.23) * mix(0.86, mix(0.42, 1.05, strand), close);
  vec2 rained = wetAt(vP.xz);
  colour *= 1.0 - 0.45 * rained.x;
  vec3 c = colour * (uSunLight * vSunny * max(dot(n, uSun), 0.0) + ambientAt(n));
  c += colour * lampsOn(vP, n, 0.3);
  vec4 air = airBetween(gl_FragCoord.xy / uScreen, dist);
  o = vec4((c * air.a + air.rgb) * alpha, alpha);
}
`;

/**
 * A rope between two points, one of which may be loose. It hangs, swings, goes taut and lies about on the ground. All of
 * this is only for the eye: what it carries is worked out in the simulation, which knows just how long it is.
 */
export class Rope {
  /** Where its points are, from the lower end to the upper one. */
  readonly points = Array.from({ length: POINTS }, () => new Vector3());
  readonly mesh: Mesh;
  readonly #was = Array.from({ length: POINTS }, () => new Vector3());
  readonly #real = Array.from({ length: POINTS }, () => new Vector3());
  #long: number;
  readonly #piece: { value: number };
  #owed = 0;
  /** It was plucked: how hard, and how long ago. */
  #pluck = 0;
  #ago = 9;

  constructor(stage: Stage, long: number) {
    this.#long = long;
    const g = new BufferGeometry();
    const spots: number[] = [];
    const faces: number[] = [];
    const n = (POINTS - 1) * PIECES;
    for (let i = 0; i <= n; i++) {
      spots.push(i / PIECES, -1, 0, i / PIECES, 1, 0);
      if (i < n) faces.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
    g.setIndex(faces);
    this.#piece = { value: long / (POINTS - 1) };
    const uniforms = { uRope: { value: this.points }, uLong: this.#piece };
    const material = stage.material({
      name: 'rope',
      vertex: VERTEX,
      fragment: FRAGMENT,
      transparent: true,
      side: 2,
      uniforms,
    });
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.wires;
    stage.scene.add(this.mesh);
    const shade = stage.shadowMaterial({ name: 'rope', vertex: VERTEX, uniforms, defines: { CASTS: 1 } });
    const twin = stage.cast(new Mesh(g, shade), this.mesh, { near: true });
    twin.frustumCulled = false;
  }

  /** Metres between its ends. Somebody may pay it out or pull it in. */
  get long(): number {
    return this.#long;
  }
  set long(metres) {
    this.#long = metres;
    this.#piece.value = metres / (POINTS - 1);
  }

  /** Lays it down somewhere, from its lower end to its upper one. `way` gives a point for each share of its length. */
  lay(way: (share: number, out: Vector3) => void): void {
    for (const [i, p] of this.#real.entries()) {
      way(i / (POINTS - 1), p);
      this.#was[i]!.copy(p);
      this.points[i]!.copy(p);
    }
    this.#owed = 0;
    this.#ago = 9;
  }

  /** It went taut, with a jerk of so many m/s. */
  pluck(speed: number): void {
    this.#pluck = Math.min(0.12, 0.03 + speed * 0.05);
    this.#ago = 0;
  }

  /** Its ends are here now. `top` is missing while nobody holds that end. */
  frame(dt: number, foot: Vec3, top: Vec3 | undefined, ground: Floor, air: Vec3): void {
    const real = this.#real;
    this.#owed = Math.min(this.#owed + dt, 0.1);
    const steps = Math.floor(this.#owed / STEP);
    this.#owed -= steps * STEP;
    const low = real.map((p) => ground(p.x, p.z, p.y) + THICK);
    const [f0, t0] = [real[0]!.clone(), real.at(-1)!.clone()];
    for (let k = 1; k <= steps; k++) this.#step(foot, top, k / steps, f0, t0, low, air);
    // Between two steps, and while the game stands still, its ends still have to be where they belong.
    real[0]!.set(foot.x, foot.y, foot.z);
    if (top) real.at(-1)!.set(top.x, top.y, top.z);

    // Taut, it is a straight line, and hums.
    const taut = top ? smoothstep(0.955, 0.995, real[0]!.distanceTo(real.at(-1)!) / this.#long) : 0;
    this.#ago += dt;
    const hum = taut * this.#pluck * Math.exp(-3.2 * this.#ago) * Math.sin(this.#ago * 46);
    const speed = Math.hypot(air.x, air.z);
    const [a, b] = [real[0]!, real.at(-1)!];
    for (const [i, out] of this.points.entries()) {
      const p = real[i]!;
      out.copy(p);
      if (taut <= 0) continue;
      const s = i / (POINTS - 1);
      // The wind of its own flight bows it a little.
      const bow = 4 * s * (1 - s) * Math.min(0.3, speed * speed * 0.00012);
      out.x = lerp(p.x, lerp(a.x, b.x, s) + (air.x / (speed || 1)) * bow, taut);
      out.y = lerp(p.y, lerp(a.y, b.y, s), taut);
      out.z = lerp(p.z, lerp(a.z, b.z, s) + (air.z / (speed || 1)) * bow, taut);
      out.x += Math.sin(Math.PI * s) * hum;
      out.z += Math.sin(2 * Math.PI * s) * hum * 0.6;
    }
  }

  #step(
    foot: Vec3,
    top: Vec3 | undefined,
    way: number,
    f0: Vector3,
    t0: Vector3,
    low: readonly number[],
    air: Vec3,
  ): void {
    const real = this.#real;
    const last = POINTS - 1;
    const piece = this.#long / last;
    const blown = 1 - Math.exp(-1.1 * STEP);
    for (const [i, p] of real.entries()) {
      const was = this.#was[i]!;
      const lies = p.y <= low[i]! + 0.004;
      const keep = (lies ? GRASS : AIR) ** STEP;
      const [vx, vy, vz] = [(p.x - was.x) * keep, (p.y - was.y) * keep, (p.z - was.z) * keep];
      was.copy(p);
      p.x += vx + (lies ? 0 : (air.x * STEP - vx) * blown);
      p.y += vy - 9.81 * STEP * STEP;
      p.z += vz + (lies ? 0 : (air.z * STEP - vz) * blown);
    }
    const pin = (): void => {
      const [a, b] = [real[0]!, real[last]!];
      a.set(lerp(f0.x, foot.x, way), lerp(f0.y, foot.y, way), lerp(f0.z, foot.z, way));
      if (top) b.set(lerp(t0.x, top.x, way), lerp(t0.y, top.y, way), lerp(t0.z, top.z, way));
    };
    for (let k = 0; k < PULLS; k++) {
      pin();
      // Now from one end and now from the other, so that neither has all the slack.
      for (let j = 0; j < last; j++) {
        const i = k % 2 ? last - 1 - j : j;
        this.#keep(i, i + 1, piece, true, top !== undefined);
      }
      for (let i = 0; i + 2 <= last; i++) this.#keep(i, i + 2, piece * BENDS, false, top !== undefined);
      for (const [i, p] of real.entries()) p.y = Math.max(p.y, low[i]!);
    }
    pin();
  }

  /** Pulls two points together if they are further apart than this, or pushes them apart if they are closer. */
  #keep(i: number, j: number, far: number, pulls: boolean, held: boolean): void {
    const [a, b] = [this.#real[i]!, this.#real[j]!];
    const d = a.distanceTo(b);
    if (pulls ? d <= far : d >= far || d < 1e-6) return;
    const [wa, wb] = [i === 0 ? 0 : 1, held && j === POINTS - 1 ? 0 : 1];
    const k = ((d - far) / d / Math.max(1, wa + wb)) * (pulls ? 1 : 0.4);
    const [x, y, z] = [(b.x - a.x) * k, (b.y - a.y) * k, (b.z - a.z) * k];
    a.set(a.x + x * wa, a.y + y * wa, a.z + z * wa);
    b.set(b.x - x * wb, b.y - y * wb, b.z - z * wb);
  }
}

/** How it hangs between two places, and how far its middle is off the straight line between them. */
export const hung =
  (from: Vec3, to: Vec3, off: Vec3 = vec3()) =>
  (share: number, out: Vector3): void => {
    const k = 4 * share * (1 - share);
    out.set(
      lerp(from.x, to.x, share) + off.x * k,
      lerp(from.y, to.y, share) + off.y * k,
      lerp(from.z, to.z, share) + off.z * k,
    );
  };

/** How the rope of a load lies that nobody has touched yet: down from its eye, and in rings beside it. */
export const coil =
  (eye: Vec3, at: Readonly<{ x: number; z: number }>, long: number, ground: Floor) =>
  (share: number, out: Vector3): void => {
    const [x0, z0] = [at.x + 0.42, at.z];
    const y0 = ground(x0, z0, eye.y) + THICK;
    // Any shorter than the way it has to go, and it would jump.
    const down = Math.hypot(x0 - eye.x, y0 - eye.y, z0 - eye.z) * 1.04;
    const s = share * long;
    const t = clamp01(s / down);
    const round = Math.max(0, s - down) / 0.42;
    const wide = 0.42 + 0.012 * round;
    const [x, z] = [at.x + Math.cos(round) * wide, at.z + Math.sin(round) * wide];
    if (s < down) out.set(lerp(eye.x, x0, t), lerp(eye.y, y0, t), lerp(eye.z, z0, t));
    else out.set(x, ground(x, z, eye.y) + THICK * (1 + 2 * (round / (2 * Math.PI))), z);
  };
