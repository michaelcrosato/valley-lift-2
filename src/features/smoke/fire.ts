/** How a wreck burns: a trail on the way down, then small flames and a lot of smoke, for the eyes and for the ears. */
import { smoothstep, type World } from '#kernel/index.ts';
import type { CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import type { BodyData } from '#features/physics/api.ts';

/** Seconds after it came down: the fire has caught, burns well, begins to go out, is out. Then the same for the smoke. */
const FLAMES = [1, 4, 26, 44] as const;
const SMOKE = [0.2, 3, 50, 110] as const;

const during = ([from, full, until, out]: readonly [number, number, number, number], t: number): number =>
  smoothstep(from, full, t) * smoothstep(out, until, t);

export class Fire {
  /** Seconds since it came down. Below 0 it is still falling. */
  down = -1;
  /** It came down in water, so nothing burns. */
  wet = false;
  #seen = false;

  /** It was wrecked just now. */
  fall(): void {
    this.#seen = true;
    this.down = -1;
    this.wet = false;
  }

  /** It meets the ground. Only the first time counts. */
  land(world: World, b: Readonly<BodyData>): void {
    this.#seen = true;
    if (this.down >= 0) return;
    this.down = 0;
    this.wet = world.use(Ground).kind(b.p.x, b.p.z, b.p.y) === 'water';
  }

  step(dt: number, world: World, c: Readonly<CraftData>, b: Readonly<BodyData>): void {
    const slow = Math.hypot(b.v.x, b.v.y, b.v.z) < 1;
    // Nobody saw it happen, because a game was loaded, or it was wrecked where it stood.
    if (!this.#seen || (this.down < 0 && slow && c.since > 1)) {
      this.land(world, b);
      this.down = c.since;
    }
    if (this.down >= 0) this.down += dt;
  }

  /** How well it burns, 0 to 1. */
  get flames(): number {
    return this.wet || this.down < 0 ? 0 : during(FLAMES, this.down);
  }

  get smoke(): number {
    return this.wet || this.down < 0 ? 0 : during(SMOKE, this.down);
  }
}
