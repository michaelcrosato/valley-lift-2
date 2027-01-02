import type { Vec3, World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import type { Loop, Mixer, Spot } from '#audio/mixer.ts';
import { Ground } from '#features/ground/api.ts';
import type { Place } from '#features/places/api.ts';
import { rainAt, wetAt } from '#features/showers/api.ts';
import { roofed, runsOff, underEave } from '../roofs.ts';

/** Seconds between two looks at which house is nearest. */
const LOOK = 0.2;
/** Metres beyond which nobody listens for it. */
const REACH = 80;

/** Rain that comes down the walls of the two houses nearest to you. */
export class Eaves {
  readonly #place: Place;
  readonly #falls: readonly { readonly spot: Spot; readonly loop: Loop }[];
  #wait = 0;

  constructor(mix: Mixer, sound: AudioBuffer, place: Place) {
    this.#place = place;
    this.#falls = [0, 1].map(() => {
      const spot = mix.spot(5, REACH);
      return { spot, loop: mix.loop(sound, spot.in) };
    });
  }

  frame(world: World, dt: number, ear: Vec3): void {
    if ((this.#wait -= dt) > 0) return;
    this.#wait = LOOK;
    const { x, z } = this.#place;
    const here = Math.hypot(ear.x - x, ear.z - z) < 90 + REACH;
    const runs = here ? runsOff(rainAt(world, x, z), wetAt(world, x, z)) : 0;
    for (const { loop } of this.#falls) loop.set(0.9 * runs, 0.88 + 0.16 * runs, 0.5);
    if (runs === 0) return;
    const to = toSite(this.#place, ear.x, ear.z);
    const far = (p: { x: number; z: number }): number => Math.hypot(p.x - to.x, p.z - to.z);
    const near = roofed.map((house) => underEave(house, to)).sort((a, b) => far(a) - far(b));
    this.#falls.forEach(({ spot }, i) => {
      const at = fromSite(this.#place, near[i]!.x, near[i]!.z);
      spot.place(at.x, world.use(Ground).height(at.x, at.z) + 0.6, at.z);
    });
  }
}
