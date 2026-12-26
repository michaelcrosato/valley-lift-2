import { Vector3, type Object3D } from 'three';
import { damp, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { isDark } from '#features/clock/api.ts';
import { passing } from '#features/people/api.ts';
import type { Place } from '#features/places/api.ts';
import type { Lamp } from '#view/lamps.ts';
import type { Built } from '#view/solid.ts';
import type { Stage } from '#view/stage.ts';

/** How far a door swings, radians, and how fast. */
const WIDE = 1.75;
const PACE = 5.5;
/** The hall lamp, as it falls out into the street: its light a metre away, and the edges of the patch it makes. */
const HALL = new Vector3(66, 40, 17);
const FULL = Math.cos(0.36);
const GONE = Math.cos(0.72);

interface Door {
  readonly spot: string;
  readonly leaves: readonly { readonly leaf: Object3D; readonly way: number }[];
  readonly lamp: Lamp;
  open: number;
}

/** Front doors that open for whoever goes in or out, and after dark let the light of the hall out into the street. */
export class Doors {
  readonly #place: Place;
  readonly #doors: Door[] = [];

  constructor(stage: Stage, place: Place, model: Built) {
    this.#place = place;
    for (const [spot, at] of Object.entries(place.spots ?? {})) {
      const leaf = at.door && model.find(`door-${spot}`);
      if (!at.door || !leaf) continue;
      const second = model.find(`door-${spot}-2`);
      const step = fromSite(place, at.door.x, at.door.z);
      const inside = fromSite(place, at.x, at.z);
      const aim = new Vector3(step.x - inside.x, 0, step.z - inside.z).normalize().setY(-0.42).normalize();
      const lamp = stage.lamps.hang(model.part(`hall-${spot}`), [0, 0, 0], {
        ...{ colour: HALL, level: 0, reach: 13, glow: 0 },
        beam: { aim, full: FULL, gone: GONE },
      });
      const leaves = [{ leaf, way: -1 }, ...(second ? [{ leaf: second, way: 1 }] : [])];
      this.#doors.push({ spot, leaves, lamp, open: 0 });
    }
  }

  frame(world: World, dt: number): void {
    for (const d of this.#doors) {
      const to = passing(world, this.#place, this.#place.spots![d.spot]!) ? 1 : 0;
      if (d.open === to) continue;
      d.open = Math.abs(d.open - to) < 0.004 ? to : damp(d.open, to, to ? PACE : PACE * 0.6, dt);
      for (const { leaf, way } of d.leaves) leaf.rotation.y = way * WIDE * d.open;
      d.lamp.level = isDark(world) ? d.open : 0;
    }
  }
}
