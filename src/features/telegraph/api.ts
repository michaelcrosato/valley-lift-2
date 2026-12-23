import { defineService, defineState, type Entity, type Vec3, type World } from '#kernel/index.ts';
import { PIN_HEIGHT, type Line } from '#world/line.ts';

export interface TelegraphService {
  readonly line: Line;
  /** The wires that are up now, one bit for each, span by span. */
  readonly up: Uint8Array;
  /** Goes up whenever a wire comes down. */
  changes: number;
}
export const Telegraph = defineService<TelegraphService>('telegraph');

/** A wire a helicopter has run into, and not broken yet. */
export interface Caught {
  readonly craft: Entity;
  readonly span: number;
  readonly wire: number;
  /** Where the wire was touched, in the world, and which way it is being pushed. */
  readonly at: Vec3;
  readonly way: Vec3;
  /** The same spot on the helicopter, in its own axes. */
  readonly on: Vec3;
  /** How fast it was going then, m/s. */
  readonly speed: number;
}

/** What has become of the wires: the bits that were cut, by where the span stands, and those that are caught now. */
export const Wires = defineState<{ readonly cut: Record<string, number>; count: number; caught: Caught[] }>(
  'telegraph.wires',
  () => ({ cut: {}, count: 0, caught: [] }),
);

/** The name a span is saved under: where it is, so that a saved game survives changes to the line elsewhere. */
export const nameOf = (line: Line, i: number): string => {
  const { from, to } = line.spans[i]!;
  const a = line.poles[from]!;
  const b = line.poles[to]!;
  return `${Math.round((a.x + b.x) / 2)},${Math.round((a.z + b.z) / 2)}`;
};

/** Metres from a spot to the nearest stretch that still has wires, seen from above, and how high they hang. */
export const wiresNear = (world: World, x: number, z: number): { away: number; top: number } | undefined => {
  const t = world.maybe(Telegraph);
  if (!t) return undefined;
  const { line, up } = t;
  let best: { away: number; top: number } | undefined;
  for (const [i, s] of line.spans.entries()) {
    if (!up[i]) continue;
    const a = line.poles[s.from]!;
    const b = line.poles[s.to]!;
    if (Math.abs(a.x - x) + Math.abs(a.z - z) > 400) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const away = Math.hypot(x - a.x - dx * f, z - a.z - dz * f);
    if (!best || away < best.away) best = { away, top: a.y + (b.y - a.y) * f + PIN_HEIGHT };
  }
  return best;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** A wire has got hold of a helicopter, or slipped off it again. */
    'telegraph:caught': { craft: Entity; span: number; wire: number; x: number; y: number; z: number };
    'telegraph:slipped': { craft: Entity; span: number; wire: number };
    /** It broke. `by` is what broke it, `count` how many that makes. */
    'telegraph:cut': {
      craft: Entity;
      span: number;
      wire: number;
      x: number;
      y: number;
      z: number;
      by: 'body' | 'rotor';
      speed: number;
      count: number;
    };
  }
}
