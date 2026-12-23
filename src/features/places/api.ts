import { defineRegistry, type Entity, type World } from '#kernel/index.ts';
import type { Site } from '#world/site.ts';
import { playerCraft, type CraftData } from '#features/flight/api.ts';
import { Body, type ColliderDesc, type Rapier, type SolidKind } from '#features/physics/api.ts';

/** Somewhere with a name where a helicopter can land and be loaded. */
export interface Place {
  /** Message id of its name. */
  readonly name: string;
  /** Who runs it. */
  readonly faction?: string;
  /** Middle of the landing pad. Heading is compass radians. `onSite` fills these in. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Land within this many metres of the middle and people come to you. */
  readonly radius: number;
  /** What it does to the land around it. */
  readonly site: Site;
  /** Fuel can be bought here. */
  readonly fuel?: boolean;
  /**
   * Where things are loaded, in the pad's own axes: where the hand cart stands, with crates in rows on its right, how
   * high they lie, and who does the carrying. `turn` is degrees clockwise from above.
   */
  readonly freight?: {
    readonly x: number;
    readonly z: number;
    readonly turn: number;
    readonly raise: number;
    readonly hands: readonly string[];
  };
  /**
   * Walls and other fixed things, in the pad's own axes: -z is ahead, y is height above the pad.
   */
  readonly solids?: (r: Rapier) => readonly { readonly kind: SolidKind; readonly shape: ColliderDesc }[];
}

export const PLACES = defineRegistry<Place>('places');

/** Where a place is, from its site.json. */
export const onSite = (site: Site): Pick<Place, 'x' | 'z' | 'heading' | 'radius' | 'site'> => ({
  x: site.x,
  z: site.z,
  heading: site.heading,
  radius: (site.pad ?? 9) + 5,
  site,
});

/** The place whose pad this spot is on. */
export const placeAt = (world: World, x: number, z: number): string | undefined => {
  for (const [id, p] of world.content(PLACES)) if (Math.hypot(p.x - x, p.z - z) <= p.radius) return id;
  return undefined;
};

/** The helicopter the player flies, where it is, and the place whose pad it is over. Needs the flight feature. */
export const playerAt = (
  world: World,
):
  | {
      readonly entity: Entity;
      readonly craft: CraftData;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly place: string | undefined;
    }
  | undefined => {
  const p = playerCraft(world);
  if (!p) return undefined;
  const { x, y, z } = world.need(p.entity, Body).p;
  return { ...p, x, y, z, place: placeAt(world, x, z) };
};

/** One thing in a layout.json file. See the "about" line in src/features/larkspur/layout.json. */
export interface Thing {
  readonly what: string;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  /** Width, height and length. */
  readonly size: readonly number[];
  readonly solid?: boolean;
}

/** A box around every solid thing in a layout, for landing beside and not in. */
export const boxes =
  (
    things: readonly Thing[],
    kind: (what: string) => SolidKind = () => 'prop',
  ): NonNullable<Place['solids']> =>
  (r) =>
    things
      .filter((t) => t.solid !== false)
      .map((t) => {
        const [w = 1, h = 1, d = 1] = t.size;
        const a = (-t.turn * Math.PI) / 360;
        return {
          kind: kind(t.what),
          shape: r.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
            .setTranslation(t.x, h / 2, t.z)
            .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) })
            .setFriction(0.7),
        };
      });
