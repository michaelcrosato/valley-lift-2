import { lerp, smoothstep, TAU, vec3, type Vec3, type World } from '#kernel/index.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { windAt } from '#features/weather/api.ts';
import type { Puffs } from '#view/puffs.ts';
import type { GroundKind } from '#world/terrain.ts';

/** How readily each kind of ground gives off what fell on it. What is dark and bare gets warm first. */
const GIVES: Record<GroundKind, number> = {
  dirt: 0.9,
  gravel: 1,
  rock: 0.8,
  grass: 0.45,
  forest: 0.5,
  water: 0,
  snow: 0,
};
/** What the sun has to give for it, by the hour. */
const warmth = daily([6.8, 0], [8.4, 1], [16.2, 1], [18, 0]);

/** Spots a second that are tried, if there is room for a lot of puffs. */
const TRIES = 11;
/** Metres from the eye. Close by one would look through it without seeing it. */
const FROM = 24;
const UNTIL = 340;
/** So many trees around a spot are a wood. It breathes out over its tops. */
const WOOD = 3;

/** How much steams off a spot, 0 to 1. While it rains nothing does, and nothing where it is dry already. */
export const steams = (kind: GroundKind, wood: boolean, wet: number, rain: number, hour: number): number =>
  Math.max(GIVES[kind], wood ? 1 : 0) * smoothstep(0.1, 0.55, wet) * smoothstep(0.06, 0, rain) * warmth(hour);

/** What it needs of all the smoke there is. */
type Air = Pick<Puffs, 'max' | 'chance' | 'add'>;

/** After a shower the sun draws the water out of the land again: wisps over the roads, and long ones over the woods. */
export class Steam {
  readonly #puffs: Air;
  readonly #wind = vec3();
  #owed = 0;

  constructor(puffs: Air) {
    this.#puffs = puffs;
  }

  frame(
    dt: number,
    world: World,
    eye: Readonly<Vec3>,
    wetAt: (x: number, z: number) => number,
    rainAt: (x: number, z: number) => number,
  ): void {
    const hour = hourOf(world);
    if (warmth(hour) <= 0) return;
    const puffs = this.#puffs;
    const ground = world.use(Ground);
    // From high up one sees more of the land, and what is close is far away.
    const wide = UNTIL + 0.9 * Math.max(0, eye.y - ground.height(eye.x, eye.z) - 60);
    this.#owed = Math.min(this.#owed + dt * TRIES * Math.min(1, puffs.max / 900), 4);
    for (; this.#owed >= 1; this.#owed--) {
      const a = puffs.chance() * TAU;
      const r = lerp(FROM, wide, Math.sqrt(puffs.chance()));
      const x = eye.x + Math.sin(a) * r;
      const z = eye.z - Math.cos(a) * r;
      const wet = wetAt(x, z);
      if (wet < 0.1) continue;
      const trees = ground.trees(x, z, 9);
      const wood = trees.length >= WOOD;
      const much = steams(ground.kind(x, z), wood, wet, rainAt(x, z), hour);
      if (puffs.chance() > much) continue;
      const top = wood ? trees.reduce((most, t) => Math.max(most, t.y + t.height), 0) - 2 : 0;
      const y = Math.max(ground.top(x, z) + 0.8, top);
      windAt(this.#wind, world, { x, y: y + 2, z });
      const { x: wx, z: wz } = this.#wind;
      const life = lerp(11, 19, puffs.chance());
      const pale = lerp(0.84, 0.92, puffs.chance());
      const size = wood ? 7 : 3.5;
      puffs.add({
        ...{ x, y, z, vx: wx * 0.4, vy: 0.2, vz: wz * 0.4, wx: wx * 0.7, wy: 0.45, wz: wz * 0.7, drag: 0.2 },
        ...{ size, grow: size * lerp(2.2, 3.4, puffs.chance()), life },
        ...{ r: pale, g: pale, b: pale * 1.02, rise: 0.05 },
        thick: lerp(0.07, 0.15, puffs.chance()) * lerp(0.6, 1, much),
      });
    }
  }
}
