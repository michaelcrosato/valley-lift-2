import { defineComponent, defineState, type Entity, type World } from '#kernel/index.ts';

/** One thing to carry. */
export interface Crate {
  readonly id: number;
  /** What it looks like and what it is called: message `cargo.<kind>`. */
  readonly kind: string;
  readonly mass: number;
  /** How easily it breaks. 0 is sand, 1 is glass. */
  readonly fragile: number;
  /** 1 is as packed, 0 is ruined. */
  condition: number;
  /** Place it has to go to. */
  readonly to: string;
}

export interface HoldData {
  crates: Crate[];
  /** What is being carried in or out right now, and how far along it is, 0 to 1. */
  moving: { crate: number; way: 'in' | 'out'; progress: number } | null;
}
/** What is inside a craft. */
export const Hold = defineComponent<HoldData>('cargo.hold');

/** Crates waiting on the ground, by place. */
export const Depot = defineState<{ next: number; at: Record<string, Crate[]> }>('cargo.depot', () => ({
  next: 1,
  at: {},
}));

export const depot = (world: World, place: string): Crate[] => (world.state(Depot).at[place] ??= []);

export const addCrate = (world: World, place: string, c: Omit<Crate, 'id' | 'condition'>): number => {
  const id = world.state(Depot).next++;
  depot(world, place).push({ ...c, id, condition: 1 });
  return id;
};

/** Seconds two people take to carry one crate between the pile and the cabin. */
export const CARRY = 5.2;

declare module '#kernel/events.ts' {
  interface GameEvents {
    'cargo:moving': { craft: Entity; crate: number; way: 'in' | 'out'; place: string };
    'cargo:loaded': { craft: Entity; crate: number; place: string };
    'cargo:unloaded': { craft: Entity; crate: number; place: string; condition: number };
    'cargo:hurt': { craft: Entity; by: number };
  }
}
