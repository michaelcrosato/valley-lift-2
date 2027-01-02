/** What comes out of a wreck: a black trail on the way down, earth where it hits, then smoke and small flames. */
import { Vector3 } from 'three';
import { rotate3, smoothstep, vec3, type Vec3, type World } from '#kernel/index.ts';
import type { CraftData, CrashCause } from '#features/flight/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import type { BodyData } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import type { Lamp, Lamps } from '#view/lamps.ts';
import { flame, type Puffs } from '#view/puffs.ts';
import { Fire } from '../fire.ts';

type Colour = readonly [number, number, number];
type Kind = ReturnType<GroundService['kind']>;

/** What flies up where it hits: the dust in the air, and the lumps in it. */
const DUG: Record<Kind, { readonly dust: Colour; readonly lumps: readonly Colour[] }> = {
  grass: {
    dust: [0.27, 0.21, 0.13],
    lumps: [
      [0.12, 0.085, 0.05],
      [0.17, 0.12, 0.07],
      [0.16, 0.18, 0.05],
    ],
  },
  forest: {
    dust: [0.22, 0.17, 0.11],
    lumps: [
      [0.11, 0.075, 0.045],
      [0.45, 0.24, 0.04],
      [0.3, 0.12, 0.03],
    ],
  },
  dirt: {
    dust: [0.36, 0.26, 0.17],
    lumps: [
      [0.2, 0.14, 0.09],
      [0.28, 0.2, 0.13],
    ],
  },
  gravel: {
    dust: [0.37, 0.34, 0.3],
    lumps: [
      [0.3, 0.29, 0.27],
      [0.2, 0.19, 0.18],
    ],
  },
  rock: {
    dust: [0.36, 0.34, 0.32],
    lumps: [
      [0.3, 0.29, 0.28],
      [0.19, 0.18, 0.18],
    ],
  },
  snow: { dust: [0.86, 0.89, 0.93], lumps: [[0.8, 0.84, 0.9]] },
  water: { dust: [0.92, 0.96, 0.98], lumps: [[0.95, 0.98, 1]] },
};
/** What flies off whatever the blades hit first. */
const CHIPS: Record<CrashCause, readonly Colour[]> = {
  tree: [
    [0.09, 0.13, 0.04],
    [0.42, 0.3, 0.06],
    [0.5, 0.4, 0.26],
  ],
  building: [
    [0.42, 0.38, 0.33],
    [0.25, 0.2, 0.16],
  ],
  wire: [[0.3, 0.3, 0.3]],
  rotor: [
    [0.14, 0.1, 0.06],
    [0.2, 0.2, 0.2],
  ],
  ground: [[0.14, 0.1, 0.06]],
  water: [[0.85, 0.9, 0.92]],
};
const GLASS: Colour = [0.62, 0.72, 0.74];

/** The middle of the engine bay in the helicopter's own axes, how far it is from there to the open, and the rotor. */
const HEARTH = { x: 0, y: 0.45, z: 2.1 };
const OPEN = 0.62;
const HUB = { x: 0, y: 1.75, z: -0.1 };

type Stream = 'trail' | 'dust' | 'smoke' | 'fire' | 'sparks';

const at = vec3();
const wind = vec3();

export class Wreck {
  readonly #puffs: Puffs;
  /** Puffs still to come. */
  readonly #owed: Record<Stream, number> = { trail: 0, dust: 0, smoke: 0, fire: 0, sparks: 0 };
  readonly #fire = new Fire();
  /** Whether it still has its windows. */
  #glazed = true;

  /** The light of its fire, and what puts that out for good. */
  readonly #light: Lamp = {
    ...{ at: new Vector3(), colour: new Vector3(15, 6.4, 1.4), level: 0 },
    ...{ reach: 34, glow: 0, flicker: 0.75, lift: 1.4 },
  };
  readonly leave: () => void;

  constructor(puffs: Puffs, lamps: Lamps) {
    this.#puffs = puffs;
    this.leave = lamps.add(this.#light);
  }

  #any<T>(list: readonly T[]): T {
    return list[Math.floor(this.#puffs.chance() * list.length)]!;
  }

  /** How many puffs a picture of this quality can afford of a wish. */
  #share(wish: number): number {
    return wish * Math.min(1, this.#puffs.max / 700);
  }

  #due(what: Stream, rate: number, dt: number): number {
    const owed = (this.#owed[what] += this.#share(rate) * dt);
    const n = Math.floor(owed);
    this.#owed[what] -= n;
    return n;
  }

  /** Lumps and splinters thrown from `p`, all round and up. */
  #chips(p: Vec3, v: Vec3, colours: readonly Colour[], many: number, fast: number, big: number): void {
    const { chance } = this.#hand;
    for (let i = Math.round(this.#share(many)); i > 0; i--) {
      const a = chance() * 6.283;
      const out = fast * (0.25 + 0.75 * chance());
      const [r, g, b] = this.#any(colours);
      const shade = 0.75 + 0.5 * chance();
      const size = big * (0.35 + chance() ** 2);
      this.#puffs.add({
        ...{ x: p.x + Math.cos(a) * 0.6, y: p.y + 0.2, z: p.z + Math.sin(a) * 0.6 },
        ...{
          vx: v.x * 0.4 + Math.cos(a) * out,
          vy: fast * (0.4 + 0.8 * chance()),
          vz: v.z * 0.4 + Math.sin(a) * out,
        },
        ...{ wx: 0, wy: 0, wz: 0, drag: 0.25, size, grow: size, life: 1.1 + 1.3 * chance() },
        ...{ r: r * shade, g: g * shade, b: b * shade, thick: 1, speck: 1, rise: -16 },
      });
    }
  }

  readonly #hand = { chance: (): number => this.#puffs.chance() };

  /** The blades hit something. */
  crash(cause: CrashCause, b: Readonly<BodyData>): void {
    this.#glazed = true;
    this.#fire.fall();
    rotate3(at, b.q, HUB);
    at.x += b.p.x;
    at.y += b.p.y;
    at.z += b.p.z;
    this.#chips(at, b.v, CHIPS[cause], cause === 'wire' ? 14 : 46, 9, 0.17);
  }

  /** It meets the ground. */
  strike(world: World, b: Readonly<BodyData>, speed: number): void {
    const { chance } = this.#hand;
    const ground = world.use(Ground);
    const kind = ground.kind(b.p.x, b.p.z, b.p.y);
    const look = DUG[kind];
    const hard = smoothstep(1, 15, speed);
    this.#fire.land(world, b);
    if (this.#glazed && hard > 0.08) {
      this.#glazed = false;
      this.#chips(b.p, b.v, [GLASS], 12 + 30 * hard, 6, 0.07);
    }
    at.x = b.p.x;
    at.y = ground.top(b.p.x, b.p.z, b.p.y);
    at.z = b.p.z;
    windAt(wind, world, b.p);
    if (kind === 'water') {
      this.#splash(b.v, hard);
      return;
    }
    this.#chips(at, b.v, look.lumps, 20 + 110 * hard, 4 + 8 * hard, 0.22);
    for (let i = Math.round(this.#share(14 + 60 * hard)); i > 0; i--) {
      const a = chance() * 6.283;
      const from = 0.4 + 2.4 * chance();
      const out = (1.5 + 8 * chance()) * (0.35 + 0.65 * hard);
      const shade = 0.82 + chance() * 0.32;
      const up = (0.5 + 3.4 * chance() ** 2) * (0.4 + 0.6 * hard);
      this.#puffs.add({
        ...{ x: at.x + Math.cos(a) * from, y: at.y + 0.3, z: at.z + Math.sin(a) * from },
        ...{ vx: b.v.x * 0.35 + Math.cos(a) * out, vy: up, vz: b.v.z * 0.35 + Math.sin(a) * out },
        ...{ wx: wind.x * 0.8, wy: 0.15, wz: wind.z * 0.8, drag: 1.5 },
        ...{ size: 0.9 + 1.3 * chance(), grow: 4.5 + 4 * chance() * (0.4 + hard) },
        life: 1.8 + 2.8 * chance(),
        ...{ r: look.dust[0] * shade, g: look.dust[1] * shade, b: look.dust[2] * shade },
        thick: (0.3 + 0.4 * hard) * (0.6 + 0.4 * chance()),
        rise: 0.4,
      });
    }
  }

  /** Water stands up in a ring, falls back as drops, and leaves a mist behind. */
  #splash(v: Vec3, hard: number): void {
    const { chance } = this.#hand;
    this.#chips(at, v, DUG.water.lumps, 40 + 190 * hard, 6 + 8 * hard, 0.1);
    for (let i = Math.round(this.#share(14 + 40 * hard)); i > 0; i--) {
      const a = chance() * 6.283;
      const from = 1 + 2.4 * chance();
      const white = 0.9 + 0.2 * chance();
      // The nearer to the middle, the higher.
      const high = (1.1 + 2.9 * chance() ** 1.5) * (0.35 + 0.65 * hard) * (1.25 - 0.2 * from);
      this.#puffs.add({
        ...{ x: at.x + Math.cos(a) * from, y: at.y - 0.05, z: at.z + Math.sin(a) * from },
        ...{ vx: v.x * 0.15 + Math.cos(a) * 1.2, vy: 0, vz: v.z * 0.15 + Math.sin(a) * 1.2 },
        ...{ wx: 0, wy: 0, wz: 0, drag: 1, size: 0.25, grow: high },
        // As long as anything takes to go up so high and come down.
        life: 1.1 * Math.sqrt(high),
        ...{ r: white * 0.93, g: white * 0.98, b: white, thick: 0.75 + 0.2 * chance(), speck: 5 },
      });
    }
    for (let i = Math.round(this.#share(8 + 14 * hard)); i > 0; i--) {
      const a = chance() * 6.283;
      this.#puffs.add({
        ...{ x: at.x + Math.cos(a) * 1.8, y: at.y + 0.5 + chance(), z: at.z + Math.sin(a) * 1.8 },
        ...{ vx: Math.cos(a) * 2, vy: 1 + 1.6 * chance(), vz: Math.sin(a) * 2 },
        ...{ wx: wind.x * 0.8, wy: 0.1, wz: wind.z * 0.8, drag: 1.2 },
        ...{ size: 1.4, grow: 4 + 3 * chance(), life: 1.8 + 1.6 * chance() },
        ...{ r: 0.86, g: 0.9, b: 0.92, thick: 0.12 + 0.12 * chance() },
      });
    }
  }

  frame(world: World, dt: number, c: Readonly<CraftData>, b: Readonly<BodyData>): void {
    this.#fire.step(dt, world, c, b);
    windAt(wind, world, b.p);
    // Fire finds its way up and out, whichever side that is.
    rotate3(at, b.q, HEARTH);
    at.x += b.p.x;
    at.y += b.p.y + OPEN;
    at.z += b.p.z;
    if (this.#fire.down < 0) {
      this.#trail(dt, b);
      return;
    }
    this.#slide(world, dt, b);
    this.#light.at.set(at.x, at.y, at.z);
    this.#light.level = this.#fire.flames;
    if (this.#fire.wet) this.#steam(dt);
    else this.#burn(dt, b);
  }

  /** Oil on a hot engine, all the way down. */
  #trail(dt: number, b: Readonly<BodyData>): void {
    const { chance } = this.#hand;
    for (let n = this.#due('trail', 34, dt); n > 0; n--) {
      const ago = chance() * dt;
      const soot = 0.03 + 0.04 * chance();
      this.#puffs.add({
        ...{ x: at.x - b.v.x * ago, y: at.y - b.v.y * ago, z: at.z - b.v.z * ago },
        ...{ vx: b.v.x * 0.7 + chance() - 0.5, vy: b.v.y * 0.7 + chance(), vz: b.v.z * 0.7 + chance() - 0.5 },
        ...{ wx: wind.x, wy: wind.y + 0.6, wz: wind.z, drag: 2.4 },
        ...{ size: 0.7, grow: 2.4 + 1.8 * chance(), life: 1.8 + 2 * chance() },
        ...{ r: soot, g: soot, b: soot * 1.06, thick: 0.3 + 0.25 * chance(), rise: 0.6, even: 1 },
      });
    }
  }

  /** It ploughs the ground for as long as it slides. */
  #slide(world: World, dt: number, b: Readonly<BodyData>): void {
    const { chance } = this.#hand;
    const speed = Math.hypot(b.v.x, b.v.z);
    if (speed < 1.5) return;
    const ground = world.use(Ground);
    const top = ground.top(b.p.x, b.p.z, b.p.y);
    if (b.p.y - top > 2.2) return;
    const look = DUG[ground.kind(b.p.x, b.p.z, b.p.y)];
    for (let n = this.#due('dust', 60 * smoothstep(1, 14, speed), dt); n > 0; n--) {
      const ago = chance() * dt;
      const x = b.p.x - b.v.x * ago + (chance() - 0.5) * 2.4;
      const z = b.p.z - b.v.z * ago + (chance() - 0.5) * 2.4;
      const shade = 0.82 + chance() * 0.32;
      this.#puffs.add({
        ...{ x, y: top + 0.3, z, vx: b.v.x * 0.4 + (chance() - 0.5) * 3, vy: 0.6 + 2 * chance() },
        ...{
          vz: b.v.z * 0.4 + (chance() - 0.5) * 3,
          wx: wind.x * 0.8,
          wy: 0.15,
          wz: wind.z * 0.8,
          drag: 1.4,
        },
        ...{ size: 1 + chance(), grow: 4 + 3.5 * chance(), life: 1.6 + 2.4 * chance() },
        ...{ r: look.dust[0] * shade, g: look.dust[1] * shade, b: look.dust[2] * shade },
        ...{ thick: 0.2 + 0.25 * chance(), rise: 0.4 },
      });
      if (chance() < 0.4) this.#chips({ x, y: top, z }, b.v, look.lumps, 2, 2 + speed * 0.3, 0.2);
    }
  }

  #burn(dt: number, b: Readonly<BodyData>): void {
    const { chance } = this.#hand;
    const { smoke, flames: fire } = this.#fire;
    const own = vec3();
    const spot = (x: number, y: number, z: number): Vec3 => {
      rotate3(own, b.q, { x: (chance() - 0.5) * x, y: (chance() - 0.5) * y, z: (chance() - 0.5) * z });
      own.x += at.x;
      own.y += at.y;
      own.z += at.z;
      return own;
    };
    for (let n = this.#due('smoke', 19 * (smoke > 0 ? 0.35 + 0.65 * smoke : 0), dt); n > 0; n--) {
      const soot = 0.018 + 0.03 * chance() + 0.06 * (1 - fire);
      const { x, y, z } = spot(0.9, 0.3, 1.3);
      this.#puffs.add({
        ...{
          x,
          y: y + 0.3 + 0.5 * fire,
          z,
          vx: (chance() - 0.5) * 0.8,
          vy: 2 + 1.6 * fire,
          vz: (chance() - 0.5) * 0.8,
        },
        ...{ wx: wind.x, wy: 1.7, wz: wind.z, drag: 0.55 },
        ...{ size: 0.9 + 0.6 * chance(), grow: 6 + 6 * chance(), life: 5 + 4 * chance() },
        ...{
          r: soot,
          g: soot,
          b: soot * 1.08,
          thick: (0.32 + 0.45 * chance()) * (0.3 + 0.7 * smoke),
          rise: 1.5,
        },
      });
    }
    for (let n = this.#due('fire', 17 * (fire > 0.02 ? 0.4 + 0.6 * fire : 0), dt); n > 0; n--) {
      // It starts in one place and spreads.
      const wide = (0.2 + 0.8 * fire) * (0.4 + 0.6 * chance());
      const at = spot(1.1 * wide, 0.2, 1.8 * wide);
      const size = (0.34 + 0.6 * chance() ** 1.5) * (0.45 + 0.55 * fire);
      this.#puffs.add(flame(chance, at, wind, size));
    }
    for (let n = this.#due('sparks', 5 * fire, dt); n > 0; n--) {
      const { x, y, z } = spot(0.8, 0.2, 1.2);
      this.#puffs.add({
        ...{
          x,
          y: y + 0.4,
          z,
          vx: (chance() - 0.5) * 1.6,
          vy: 2 + 2.4 * chance(),
          vz: (chance() - 0.5) * 1.6,
        },
        ...{
          wx: wind.x,
          wy: 1.8,
          wz: wind.z,
          drag: 0.8,
          size: 0.035,
          grow: 0.02,
          life: 0.7 + 1.1 * chance(),
        },
        ...{ r: 1, g: 0.7, b: 0.4, thick: 1, glow: 9, speck: 1 },
      });
    }
  }

  /** A hot engine in cold water. */
  #steam(dt: number): void {
    const { chance } = this.#hand;
    for (let n = this.#due('smoke', 16 * smoothstep(14, 1, this.#fire.down), dt); n > 0; n--) {
      const pale = 0.7 + 0.16 * chance();
      this.#puffs.add({
        ...{ x: at.x + (chance() - 0.5) * 2.2, y: at.y - 0.4, z: at.z + (chance() - 0.5) * 2.2 },
        ...{ vx: (chance() - 0.5) * 1.4, vy: 1.4 + chance(), vz: (chance() - 0.5) * 1.4 },
        ...{ wx: wind.x * 0.9, wy: 0.7, wz: wind.z * 0.9, drag: 0.8 },
        ...{ size: 0.8, grow: 3.5 + 3 * chance(), life: 1.8 + 2 * chance() },
        ...{ r: pale, g: pale, b: pale * 1.02, thick: 0.12 + 0.2 * chance(), rise: 0.8 },
      });
    }
  }
}
