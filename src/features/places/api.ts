import { defineRegistry, headingToQuat, vec3, type Quat, type Vec3, type World } from '#kernel/index.ts';
import type { ColliderDesc, Rapier, SolidKind } from '#features/physics/api.ts';

/** Somewhere with a name where a helicopter can land and be loaded. */
export interface Place {
  /** Message id of its name. */
  readonly name: string;
  /** Who runs it. */
  readonly faction?: string;
  /** Middle of the landing pad. Heading is compass radians. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Land within this many metres of the middle and people come to you. */
  readonly radius: number;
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

/** The place whose pad this spot is on. */
export const placeAt = (world: World, x: number, z: number): string | undefined => {
  for (const [id, p] of world.content(PLACES)) if (Math.hypot(p.x - x, p.z - z) <= p.radius) return id;
  return undefined;
};

/** A spot measured from the pad in its own axes, in the world. */
export const fromPlace = (
  p: Pick<Place, 'x' | 'z' | 'heading'>,
  x: number,
  z: number,
): { x: number; z: number } => {
  const c = Math.cos(p.heading);
  const s = Math.sin(p.heading);
  return { x: p.x + x * c - z * s, z: p.z + x * s + z * c };
};

export const placeQuat = (p: Pick<Place, 'heading'>): Quat => headingToQuat(p.heading);
export const placeSpot = (p: Pick<Place, 'x' | 'z' | 'heading'>, y: number, x = 0, z = 0): Vec3 => {
  const q = fromPlace(p, x, z);
  return vec3(q.x, y, q.z);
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
