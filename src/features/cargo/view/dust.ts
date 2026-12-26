/** What comes out of a cabin when a sack in it has burst: a white cloud, at first through the cracks and then out of the door. */
import { clamp01, rotate3, vec3, type Entity, type Vec3, type World } from '#kernel/index.ts';
import { Craft, doorOpen } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import type { Puffs } from '#view/puffs.ts';
import type { Stage } from '#view/stage.ts';
import { Hold } from '../api.ts';

type Colour = readonly [number, number, number];
/** Which freight is as fine as that, and its colour. */
const FINE: Readonly<Partial<Record<string, Colour>>> = { flour: [0.95, 0.92, 0.86] };

/** A cabin door: how far out it is, and from where to where it goes along the craft and up. `DOOR` in assets/heron/heron.py. */
const DOOR = { x: 1.16, from: -1.6, to: 0.58, low: -0.95, high: 0.75 } as const;
/** Seconds for which the bang squeezes it out through every crack. */
const BANG = 0.45;
/** Puffs a second while it does, out of an open door, and out of a closed cabin, when the air in there is full of it. */
const RATE = { bang: 260, open: 34, shut: 4 } as const;
/** What share of it goes in a second. */
const GOES = { bang: 0.3, open: 0.2, shut: 0.025 } as const;
/** Further off than this nobody sees it, metres. */
const SEEN = 420;

interface Cloud {
  readonly colour: Colour;
  /** How full of it the air in there is, 0 to 1. */
  full: number;
  /** Seconds of the bang still to come. */
  bang: number;
  owed: number;
}

const at = vec3();
const speed = vec3();
const air = vec3();
const wash = { x: 0, z: 0 };

export class Dust {
  readonly #stage: Stage;
  readonly #puffs: Puffs;
  readonly #clouds = new Map<Entity, Cloud>();

  constructor(stage: Stage, puffs: Puffs) {
    this.#stage = stage;
    this.#puffs = puffs;
  }

  clear(): void {
    this.#clouds.clear();
  }

  /** The freight has taken a knock, of so much harm. */
  burst(world: World, craft: Entity, by: number): void {
    const what = world.get(craft, Hold)?.crates.find((c) => FINE[c.kind]);
    const colour = what && FINE[what.kind];
    if (!colour) return;
    let cloud = this.#clouds.get(craft);
    if (!cloud) this.#clouds.set(craft, (cloud = { colour, full: 0, bang: 0, owed: 0 }));
    cloud.full = clamp01(cloud.full + 0.25 + by * 8);
    cloud.bang = BANG;
  }

  frame(world: World, dt: number): void {
    const eye = this.#stage.camera.position;
    for (const [e, cloud] of this.#clouds) {
      const craft = world.get(e, Craft);
      const body = world.get(e, Body);
      if (!craft || !body || cloud.full < 0.03) {
        this.#clouds.delete(e);
        continue;
      }
      const open = ([-1, 1] as const).filter((side) => craft.wrecked || doorOpen(craft, side));
      const how = cloud.bang > 0 ? 'bang' : open.length > 0 ? 'open' : 'shut';
      const much = how === 'bang' ? Math.sqrt(cloud.full) : cloud.full;
      cloud.owed += dt * RATE[how] * much * Math.min(1, this.#puffs.max / 900);
      cloud.full *= Math.exp(-GOES[how] * dt);
      cloud.bang -= dt;
      if (Math.hypot(eye.x - body.p.x, eye.z - body.p.z) > SEEN) cloud.owed = 0;
      if (cloud.owed < 1) continue;
      windAt(air, world, body.p);
      for (; cloud.owed >= 1; cloud.owed--) this.#puff(cloud, how, open, body);
    }
  }

  #puff(
    { colour, full }: Cloud,
    how: keyof typeof RATE,
    open: readonly (-1 | 1)[],
    body: { readonly p: Vec3; readonly q: Parameters<typeof rotate3>[1]; readonly v: Vec3 },
  ): void {
    const chance = (): number => this.#puffs.chance();
    const opening = how === 'open';
    const side = opening ? open[Math.floor(chance() * open.length)]! : chance() < 0.5 ? -1 : 1;
    // Out of the opening, or from somewhere round its edge.
    let [along, up] = [chance(), chance() ** (opening ? 1.6 : 1)];
    if (!opening) {
      const edge = chance() < 0.5;
      const end = chance() < 0.5 ? 0 : 1;
      if (edge) along = end;
      else up = end;
    }
    const { from, to, low, high, x } = DOOR;
    rotate3(at, body.q, vec3(side * x, low + up * (high - low), from + along * (to - from)));
    const [px, py, pz] = [body.p.x + at.x, body.p.y + at.y, body.p.z + at.z];
    const push = opening ? 0.5 + 0.8 * chance() : how === 'bang' ? 0.6 + 3.6 * chance() ** 1.5 : 0.4;
    rotate3(speed, body.q, vec3(side * push, (chance() - 0.35) * 0.7 * push, (chance() - 0.5) * 0.9 * push));
    this.#stage.wash(wash, px, py, pz);
    const shade = 0.94 + 0.08 * chance();
    this.#puffs.add({
      ...{ x: px, y: py, z: pz },
      ...{ vx: body.v.x + speed.x, vy: body.v.y + speed.y, vz: body.v.z + speed.z },
      ...{ wx: air.x * 0.6 + wash.x * 0.5, wy: 0, wz: air.z * 0.6 + wash.z * 0.5, drag: opening ? 0.9 : 1.6 },
      size: opening ? 0.55 : 0.35,
      grow: (opening ? 2.2 : 2.6) + 1.8 * chance(),
      life: (how === 'bang' ? 1.3 : 2.4) + 2.4 * chance(),
      ...{ r: colour[0] * shade, g: colour[1] * shade, b: colour[2] * shade },
      thick: (0.13 + 0.3 * full) * (0.5 + 0.6 * chance()),
      // It is heavier than smoke, and settles.
      rise: -0.12,
    });
  }
}
