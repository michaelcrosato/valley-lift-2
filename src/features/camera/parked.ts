import { clamp, damp, quatToHeading, smoothstep, type World } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import type { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { SIGHTS, type Spot } from './api.ts';

/** Radians from behind the tail to where one flank and what happens beside it are in view. */
const ROUND = 0.9;
/** Seconds the camera stays once there is nothing left to see. The next crate may be on its way. */
const STAYS = 1.8;

/**
 * Where the camera stands while the helicopter does. From behind the tail a pilot sees where they are going, but not who
 * is hammering at the side. So it strolls round, and is back behind the tail before the skids leave the ground.
 */
export class Parked {
  /** Radians round from the tail. Positive shows the left side. */
  swing = 0;
  /** What it looks at besides the machine, metres from it. */
  readonly gaze = { x: 0, z: 0 };
  #turning = 0;
  #side = 0;
  #want = 0;
  #seen = 99;

  reset(): void {
    this.swing = this.#turning = this.#side = this.#want = this.gaze.x = this.gaze.z = 0;
    this.#seen = 99;
  }

  /** `own` is true while the player has turned the view to where they want it. */
  step(world: World, craft: NonNullable<ReturnType<typeof playerCraft>>, dt: number, own: boolean): void {
    const { read, stick, wrecked } = craft.craft;
    const body = world.need(craft.entity, Body);
    const stands = read.landed && read.landedFor > 1.2 && !wrecked && stick.climb < 0.05;
    let spot: Spot | undefined;
    if (stands) {
      for (const find of world.content(SIGHTS).values()) if ((spot = find(world, craft.entity))) break;
      if (spot) {
        const at = toSite({ x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) }, spot.x, spot.z);
        // Whoever goes round the nose does not take the camera along until they are clearly on the other side.
        if (this.#side === 0 || Math.abs(at.x) > 0.8) this.#side = at.x < 0 ? -1 : 1;
        this.#want = -this.#side * (ROUND + 0.4 * smoothstep(1.5, 5, -at.z));
        this.#seen = 0;
      } else if ((this.#seen += dt) > STAYS) this.#want = 0;
    } else {
      this.#want = 0;
      this.#seen = 99;
    }
    if (this.#want === 0 && Math.abs(this.swing) < 0.05) this.#side = 0;

    const most = Math.min(dt, 0.05);
    if (stands && own) this.#turning = damp(this.#turning, 0, 4, dt);
    else {
      const stiff = stands ? 1.7 : 3.8;
      this.#turning += ((this.#want - this.swing) * stiff * stiff - this.#turning * 2 * stiff) * most;
    }
    this.swing = clamp(this.swing + this.#turning * most, -1.6, 1.6);
    const reach = spot
      ? Math.min(0.32, 3.4 / Math.max(1, Math.hypot(spot.x - body.p.x, spot.z - body.p.z)))
      : 0;
    this.gaze.x = damp(this.gaze.x, spot ? (spot.x - body.p.x) * reach : 0, 1.6, dt);
    this.gaze.z = damp(this.gaze.z, spot ? (spot.z - body.p.z) * reach : 0, 1.6, dt);
  }
}
