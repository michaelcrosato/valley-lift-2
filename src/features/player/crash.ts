import type { World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';

/** Seconds the wreck has to lie still before the way home is offered, and after how many it is offered in any case. */
const STILL = 1.2;
const MOST = 15;

/** Watches the wreck come to rest. The question of what now can wait until there is nothing left to see fall. */
export class Aftermath {
  #still = 0;
  #over = false;

  /** Asked before every picture: whether it is time to offer the way home. */
  over(dt: number, world: World): boolean {
    const p = playerCraft(world);
    if (!p?.craft.wrecked) {
      this.#still = 0;
      return (this.#over = false);
    }
    const { v } = world.need(p.entity, Body);
    this.#still = Math.hypot(v.x, v.y, v.z) < 0.8 ? this.#still + dt : 0;
    return (this.#over ||= this.#still > STILL || p.craft.since > MOST);
  }
}
