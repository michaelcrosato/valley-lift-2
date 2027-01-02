import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { TAU, vec3, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { windAt } from '#features/weather/api.ts';
import { shapeRange, type Solids } from '#view/solid.ts';
import type { Stage } from '#view/stage.ts';
import type { Cover } from '../api.ts';

/** So many can fly and lie about at once. After that the oldest is gone. */
const MOST = 16;
/** Metres at which one turns into its simpler shape. */
const TURNS = 56;
/** Seconds one lies in the grass before somebody has picked it up. */
const LIES = 150;
/** How fast it sinks, m/s: canvas with a nut in every corner. How quickly the air takes it along, 1/s. */
const SINKS = 3.4;
const TAKEN = 2.3;
/** It goes up again when the wind over the grass is stronger than this, m/s. */
const LIFTS = 6.5;

/** Compared with a hat: how large it is, and how much redder, greener and bluer. */
const LIKE: Record<Cover, { readonly size: number; readonly tint: readonly [number, number, number] }> = {
  hat: { size: 1, tint: [0, 0, 0] },
  sheet: { size: 1.2, tint: [0.7, 0.75, 1.25] },
};

interface Flown {
  readonly p: Vector3;
  readonly v: Vector3;
  readonly q: Quaternion;
  /** What it turns about. */
  readonly axis: Vector3;
  readonly what: Cover;
  readonly since: number;
  lies: boolean;
}

const m = new Matrix4();
const s = new Vector3();
const turn = new Quaternion();
const flat = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** What a rotor has blown off a haycock: it sails off, turning over and over, and comes down in the grass somewhere. */
export class FlownCloths {
  readonly #all: Flown[] = [];
  readonly #meshes: readonly InstancedMesh[];
  readonly #stage: Stage;
  readonly #wind = vec3();
  readonly #wash = { x: 0, z: 0 };

  constructor(stage: Stage, solids: Solids, file: GLTF) {
    this.#stage = stage;
    this.#meshes = [
      solids.many(file, 'hat-flown-near', MOST, { range: shapeRange(0, TURNS) }),
      solids.many(file, 'hat-flown-mid', MOST, { range: shapeRange(TURNS, 800) }),
    ];
    for (const mesh of this.#meshes) {
      mesh.count = 0;
      mesh.visible = false;
      stage.scene.add(mesh);
    }
  }

  add(what: Cover, x: number, y: number, z: number, now: number): void {
    const c = Math.random;
    this.#stage.wash(this.#wash, x, y, z);
    if (this.#all.length >= MOST) this.#all.shift();
    this.#all.push({
      p: new Vector3(x, y + 2, z),
      v: new Vector3(this.#wash.x * 0.4, 3.5 + 2 * c(), this.#wash.z * 0.4),
      q: new Quaternion().setFromAxisAngle(UP, c() * TAU),
      axis: new Vector3(c() - 0.5, 0.3 * (c() - 0.5), c() - 0.5).normalize(),
      ...{ what, since: now, lies: false },
    });
  }

  clear(): void {
    this.#all.length = 0;
  }

  frame(world: World, dt: number): void {
    while (this.#all[0] && world.time - this.#all[0].since > LIES) this.#all.shift();
    for (let left = Math.min(dt, 0.5); left > 1e-6; left -= 1 / 30)
      for (const c of this.#all) this.#step(world, c, Math.min(left, 1 / 30));
    for (const mesh of this.#meshes) {
      mesh.count = this.#all.length;
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      const a = mesh.instanceMatrix.array as Float32Array;
      for (const [i, c] of this.#all.entries()) {
        const { size, tint } = LIKE[c.what];
        m.compose(c.p, c.q, s.setScalar(size)).toArray(a, i * 16);
        for (const k of [0, 1, 2] as const) a[i * 16 + 3 + 4 * k] = tint[k];
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  #step(world: World, c: Flown, dt: number): void {
    const { p, v } = c;
    const floor = world.use(Ground).height(p.x, p.z) + 0.05;
    this.#stage.wash(this.#wash, p.x, p.y, p.z);
    windAt(this.#wind, world, p);
    const ax = this.#wind.x + this.#wash.x;
    const az = this.#wind.z + this.#wash.z;
    const blows = Math.hypot(this.#wash.x, this.#wash.z);
    if (c.lies) {
      if (blows < LIFTS) return;
      v.set(ax * 0.3, 2.4, az * 0.3);
      c.lies = false;
    }
    const k = 1 - Math.exp(-TAKEN * dt);
    v.x += (ax - v.x) * k;
    v.z += (az - v.z) * k;
    // A strong wind gets under it, and carries it up as well as along.
    v.y += (Math.min(5, blows * 0.42) - SINKS - v.y) * k;
    p.addScaledVector(v, dt);
    const past = Math.hypot(ax - v.x, v.y, az - v.z);
    c.q.premultiply(turn.setFromAxisAngle(c.axis, Math.min(9, 0.9 + past * 0.8) * dt)).normalize();
    if (p.y > floor) return;
    p.y = floor;
    v.y = 0;
    v.x *= Math.exp(-7 * dt);
    v.z *= Math.exp(-7 * dt);
    // It lays itself flat, whichever way it was going round.
    const yaw = Math.atan2(2 * (c.q.w * c.q.y + c.q.x * c.q.z), 1 - 2 * (c.q.y ** 2 + c.q.x ** 2));
    c.q.slerp(flat.setFromAxisAngle(UP, yaw), 1 - Math.exp(-9 * dt));
    c.lies = blows < LIFTS && Math.hypot(v.x, v.z) < 0.4 && Math.abs(c.q.x) + Math.abs(c.q.z) < 0.04;
  }
}
