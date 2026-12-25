import { smoothstep, type Vec3, type World } from '#kernel/index.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';

/** Slower than this for so many seconds, and a wreck lies still. */
const SLOW = 0.8;
const STILL = 0.7;
/** How many directions it looks from before it goes. */
const WAYS = 24;
/** Going on round, radians a second, once it has found its place. Smoke and fire look better for it. */
const STROLL = 0.025;

/** How much stands between a wreck and an eye `back` metres behind and `up` above, looking along `yaw`. */
export const hidden = (
  ground: Pick<GroundService, 'trees' | 'top'>,
  p: Readonly<Vec3>,
  yaw: number,
  back: number,
  up: number,
): number => {
  const dx = -Math.sin(yaw);
  const dz = Math.cos(yaw);
  let much = 0;
  for (const t of ground.trees(p.x + dx * back * 0.5, p.z + dz * back * 0.5, back * 0.5 + 6)) {
    const along = (t.x - p.x) * dx + (t.z - p.z) * dz;
    if (along < -1 || along > back + 2) continue;
    const off = Math.abs((t.x - p.x) * dz - (t.z - p.z) * dx);
    const wide = 1.2 + t.crown * 0.4;
    much += smoothstep(wide + 2.5, wide - 0.5, off) * (t.height > 5 ? 1 : 0.4);
  }
  for (let s = 0.2; s <= 1; s += 0.2) {
    const line = p.y + up * s;
    much += 0.8 * smoothstep(-0.6, 1.2, ground.top(p.x + dx * back * s, p.z + dz * back * s, p.y) - line);
  }
  return much;
};

/**
 * Whoever watches a wreck stands still while it tumbles. Once it has come to rest they stroll round it, to where nothing
 * stands in front.
 */
export class Round {
  #still = 0;
  #to: number | undefined;

  reset(): void {
    this.#still = 0;
    this.#to = undefined;
  }

  /** The direction to look in, or nothing while it still moves. */
  step(world: World, p: Readonly<Vec3>, v: Readonly<Vec3>, yaw: number, dt: number): number | undefined {
    this.#still = Math.hypot(v.x, v.y, v.z) < SLOW ? this.#still + dt : 0;
    if (this.#to !== undefined) return (this.#to += STROLL * dt);
    if (this.#still < STILL) return undefined;
    const ground = world.use(Ground);
    let least = Infinity;
    let best = yaw;
    for (let i = 0; i < WAYS; i++) {
      // Nearest first: ahead, a little left, a little right, and so on round to behind.
      const turn = ((i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 2 * Math.PI) / WAYS;
      const cost = hidden(ground, p, yaw + turn, 15, 4) + 0.12 * Math.abs(turn);
      if (cost < least - 1e-6) {
        least = cost;
        best = yaw + turn;
      }
    }
    return (this.#to = best);
  }
}
