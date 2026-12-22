import { clamp, defineRegistry, defineState, type World } from '#kernel/index.ts';

/** One of the sides in the war over the valley. */
export interface Faction {
  readonly name: string;
  readonly about: string;
  /** Colour on maps and lists, and a shape so nobody has to tell sides apart by colour alone. */
  readonly colour: string;
  readonly mark: 'shield' | 'star' | 'hex' | 'hand' | 'wave';
  /** How it feels about the others, -1 to 1. Helping one side is noticed by the rest. */
  readonly feels: Readonly<Record<string, number>>;
}
export const FACTIONS = defineRegistry<Faction>('factions');

/** Something a faction remembers about you. */
export interface Memory {
  readonly faction: string;
  /** Message id describing it, with its values. */
  readonly deed: string;
  readonly params: Readonly<Record<string, string | number>>;
  /** How much it moved them, -1 to 1. */
  readonly weight: number;
  readonly time: number;
}

export interface StandingData {
  /** -1 hates you, 0 has no opinion, 1 would do anything for you. */
  toward: Record<string, number>;
  memories: Memory[];
}
export const Standing = defineState<StandingData>('factions.standing', () => ({ toward: {}, memories: [] }));

export const standing = (world: World, faction: string): number => world.state(Standing).toward[faction] ?? 0;

/** Makes a faction remember a deed. Its friends and enemies hear about it too, and care less. */
export const remember = (
  world: World,
  faction: string,
  deed: string,
  weight: number,
  params: Memory['params'] = {},
): void => {
  const s = world.state(Standing);
  s.memories.push({ faction, deed, params, weight, time: world.time });
  const move = (id: string, by: number): void => {
    const before = s.toward[id] ?? 0;
    // The better they know you, the less one more deed changes.
    const after = clamp(before + by * (1 - Math.abs(before) * 0.6), -1, 1);
    if (Math.abs(after - before) < 1e-4) return;
    s.toward[id] = after;
    world.emit('factions:moved', { faction: id, by: after - before, now: after });
  };
  move(faction, weight);
  for (const [id, other] of world.content(FACTIONS))
    if (id !== faction) move(id, weight * (other.feels[faction] ?? 0) * 0.15);
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'factions:moved': { faction: string; by: number; now: number };
  }
}
