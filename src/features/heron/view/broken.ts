/** What a crash does to the look of a Heron: stubs in place of blades, a folded tail, soot, and pieces that fly off. */
import { Matrix4, Quaternion, Vector3, Vector4, type InstancedMesh, type Object3D } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { damp, smoothstep } from '#kernel/index.ts';
import type { CraftData } from '#features/flight/api.ts';
import type { GroundService } from '#features/ground/api.ts';
import type { BodyData } from '#features/physics/api.ts';
import type { Built, Solids } from '#view/solid.ts';
import type { Stage } from '#view/stage.ts';
import { HERON } from '../numbers.ts';
import { tumble, type Loose } from './tumble.ts';

/** How high the tail folds, and from where to where. assets/heron/heron.py has rings for it there. */
const FOLD = { value: new Vector3(0.4, 4.04, 4.46) };
/** It burns in the engine bay. */
const HEARTH = { value: new Vector3(0, 1.05, 2.1) };
/** The lowest thing on the tail. */
const TIP = new Vector3(0, -0.38, 8.74);

/** The pieces in assets/places/wreck.py: how many there can be, half their width and length, and how fast they fall. */
const PIECES = {
  'blade-length': { many: 3, wide: 0.2, long: 1.15, falls: 19 },
  'blade-tip': { many: 4, wide: 0.2, long: 1, falls: 18 },
  'tail-blade': { many: 2, wide: 0.1, long: 0.55, falls: 16 },
  panel: { many: 7, wide: 0.3, long: 0.4, falls: 9 },
  'panel-pale': { many: 6, wide: 0.2, long: 0.3, falls: 8 },
} as const;
type Piece = keyof typeof PIECES;

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const turn = new Quaternion();
const own = new Quaternion();
const matrix = new Matrix4();
const ONE = new Vector3(1, 1, 1);
const ACROSS = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** Everything that has come off, wherever it lies by now. */
export class Pieces {
  readonly #lots: { readonly mesh: InstancedMesh; readonly loose: Loose[]; readonly many: number }[] = [];
  readonly #by = new Map<Piece, number>();

  constructor(stage: Stage, solids: Solids, file: GLTF) {
    for (const [name, k] of Object.entries(PIECES)) {
      const mesh = solids.many(file, name, k.many, { reach: { near: true } });
      mesh.count = 0;
      mesh.visible = false;
      stage.scene.add(mesh);
      this.#by.set(name as Piece, this.#lots.length);
      this.#lots.push({ mesh, loose: [], many: k.many });
    }
  }

  /** Lets one go: from here, facing this way, at this speed, turning like this. */
  throw(piece: Piece, p: Vector3, q: Quaternion, v: Vector3, w: Vector3): void {
    const lot = this.#lots[this.#by.get(piece)!]!;
    if (lot.loose.length >= lot.many) return;
    const { wide, long, falls } = PIECES[piece];
    lot.loose.push({ p: p.clone(), q: q.clone(), v: v.clone(), w: w.clone(), wide, long, falls, still: 0 });
  }

  clear(): void {
    for (const l of this.#lots) l.loose.length = l.mesh.count = 0;
  }

  frame(dt: number, height: (x: number, z: number, y: number) => number): void {
    for (const { mesh, loose } of this.#lots) {
      mesh.visible = loose.length > 0;
      if (!mesh.visible) continue;
      mesh.count = loose.length;
      loose.forEach((l, i) => {
        tumble(l, dt, height);
        mesh.setMatrixAt(i, matrix.compose(l.p, l.q, ONE));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** The state one helicopter is in. */
export class Broken {
  /** For the shaders of this one helicopter: see `kink` in src/view/solid.ts. */
  readonly #kink = { value: new Vector4() };
  readonly uniforms = { uKink: this.#kink, uFold: FOLD, uHearth: HEARTH };
  readonly #model: Built;
  readonly #stubs: Object3D;
  readonly #glass: readonly Object3D[];
  readonly #tail: Vector3;
  /** Somebody saw it lose its blades. If not, it was a wreck long before anyone looked. */
  #seen = false;
  /** How hard it has hit the ground, 0 to 1, and how long ago it first did. */
  #hard = 0;
  #down = 0;
  /** Whether the tail has thrown its blades. */
  #bare = false;
  /** Which way the tail went, in the helicopter's own axes. */
  readonly #way = new Vector3();

  constructor(make: (uniforms: Broken['uniforms']) => Built, solids: Solids, file: GLTF) {
    this.#model = make(this.uniforms);
    this.#stubs = solids.build(file, { only: ['stubs'], reach: { near: true } }).root;
    this.#stubs.visible = false;
    this.#model.part('rotor').add(this.#stubs);
    this.#glass = ['cabin-glass', 'door-left-glass', 'door-right-glass'].map((n) => this.#model.part(n));
    this.#tail = this.#model.part('tail-rotor').position.clone();
  }

  get model(): Built {
    return this.#model;
  }

  /** How bright its lamps are, 0 or 1. */
  lit = 1;

  /** Another game was loaded. */
  forget(): void {
    this.#seen = false;
  }

  /** The rotor hits something and flies to pieces, each from where it was, the way it was going. */
  shatter(craft: Readonly<CraftData>, body: Readonly<BodyData>, pieces: Pieces, chance: () => number): void {
    this.#seen = true;
    this.#bare = false;
    this.#hard = this.#down = 0;
    const { hub, speed } = HERON.rotor;
    const share = Math.min(1, craft.rotor.speed / speed);
    if (share < 0.15) return;
    const { root } = this.#model;
    for (let k = 0; k < 4; k++) {
      const at = craft.rotor.angle + (k * Math.PI) / 2;
      const sin = Math.sin(at);
      const cos = Math.cos(at);
      for (const [piece, out] of [
        ['blade-length', 4.1],
        ['blade-tip', 5.95],
      ] as const) {
        // One of the stubs is so long that nothing else is left of its middle.
        if (piece === 'blade-length' && k === 2) continue;
        a.set(hub.x - sin * out, hub.y, hub.z - cos * out)
          .applyQuaternion(root.quaternion)
          .add(root.position);
        // Slower than they really go, or nobody would see them.
        const round = share * (17 + 19 * chance());
        const away = 1 + 7 * chance();
        b.set(-cos * round - sin * away, 1 + 8 * chance(), sin * round - cos * away)
          .applyQuaternion(root.quaternion)
          .add(body.v);
        c.set((chance() - 0.5) * 11, share * (6 + 11 * chance()), (chance() - 0.5) * 11);
        own.copy(root.quaternion).multiply(turn.setFromAxisAngle(UP, at));
        pieces.throw(piece, a, own, b, c);
      }
    }
  }

  /** It meets the ground at so many metres a second. */
  strike(speed: number, body: Readonly<BodyData>, pieces: Pieces, chance: () => number): void {
    this.#seen = true;
    const hard = smoothstep(2.5, 13, speed);
    const { root } = this.#model;
    if (hard > this.#hard) {
      // The tail goes on down when the body stops.
      own.copy(root.quaternion).invert();
      this.#way.set(0, -1, 0).applyQuaternion(own);
      this.#way.x += (chance() - 0.5) * 1.1;
      this.#way.normalize();
    }
    this.#hard = Math.max(this.#hard, hard);
    const throw_ = (piece: Piece, x: number, y: number, z: number): void => {
      a.set(x, y, z).applyQuaternion(root.quaternion).add(root.position);
      b.set(x * 3.5 + (chance() - 0.5) * 5, 0, (chance() - 0.5) * 7).applyQuaternion(root.quaternion);
      b.y = 2.5 + chance() * (2 + 4 * hard);
      b.addScaledVector(body.v, 0.7);
      c.set((chance() - 0.5) * 16, (chance() - 0.5) * 16, (chance() - 0.5) * 16);
      own.setFromAxisAngle(b.clone().normalize(), chance() * 6);
      pieces.throw(piece, a, own, b, c);
    };
    for (let n = Math.round(4 * hard); n > 0; n--) {
      throw_('panel', chance() < 0.5 ? -1.1 : 1.1, -0.7 + chance() * 0.7, -2.5 + 5 * chance());
      throw_('panel-pale', chance() < 0.5 ? -0.9 : 0.9, 0.4 + chance() * 0.5, -2 + 4 * chance());
    }
    if (this.#bare || this.#hard < 0.35) return;
    this.#bare = true;
    for (const y of [0.6, -0.6]) throw_('tail-blade', -0.5, 0.95 + y, 8.2);
  }

  /** Says true once when it is whole again. */
  frame(craft: Readonly<CraftData>, ground: GroundService, dt: number): boolean {
    const { root } = this.#model;
    const kink = this.#kink.value;
    const { wrecked } = craft;
    const was = this.lit === 0;
    this.#stubs.visible = wrecked;
    this.lit = wrecked ? 0 : 1;
    if (!wrecked) {
      if (kink.z > 0) for (const g of this.#glass) g.visible = true;
      this.#seen = this.#bare = false;
      this.#hard = this.#down = 0;
      kink.set(0, 0, 0, 0);
      this.#model.part('tail-rotor').position.copy(this.#tail);
      return was;
    }
    if (!this.#seen) {
      this.#seen = true;
      this.#hard = 0.8;
      this.#bare = true;
      this.#down = craft.since;
      this.#way.set(0.3, -0.95, 0);
      kink.z = 0.8;
    }
    if (this.#hard > 0) this.#down += dt;
    for (const g of this.#glass) g.visible = this.#hard < 0.15;
    this.#model.part('tail-blades').visible &&= !this.#bare;
    kink.z = damp(kink.z, this.#hard, 16, dt);
    kink.w = this.#hard > 0 ? smoothstep(3, 45, this.#down) : 0;
    const bend = this.#bend(root, ground, 0.4 * this.#hard);
    kink.x = damp(kink.x, -this.#way.y * bend, 14, dt);
    kink.y = damp(kink.y, this.#way.x * bend, 14, dt);
    this.#fold(a.copy(this.#tail), kink.x, kink.y);
    this.#model.part('tail-rotor').position.copy(a);
    return false;
  }

  /** Where something behind the fold is once the tail is bent like this. */
  #fold(p: Vector3, down: number, side: number): Vector3 {
    const { x: up, y: from, z: to } = FOLD.value;
    b.set(0, up, (from + to) / 2);
    p.sub(b).applyAxisAngle(ACROSS, down).applyAxisAngle(UP, side);
    return p.add(b);
  }

  /** As far as the blow bent it, but never into the ground: where that is in the way the tail is pushed up. */
  #bend(root: Object3D, ground: GroundService, most: number): number {
    const over = (bend: number): boolean => {
      c.copy(TIP);
      this.#fold(c, -this.#way.y * bend, this.#way.x * bend);
      c.applyQuaternion(root.quaternion).add(root.position);
      return c.y > ground.height(c.x, c.z, c.y) + 0.05;
    };
    if (over(most)) return most;
    let low = -0.6;
    let high = most;
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      if (over(mid)) low = mid;
      else high = mid;
    }
    return low;
  }
}
