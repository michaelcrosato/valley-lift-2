import {
  defineComponent,
  defineRegistry,
  defineState,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { PLACES } from '#features/places/api.ts';
import { pileOf } from './cart.ts';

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
  /** Where it stands on the ground, or which space in the cabin it takes. */
  at: { readonly x: number; readonly z: number; readonly heading: number } | { readonly slot: number };
}

/** The part of a craft that crates go into, in the craft's own axes. */
export interface Cabin {
  /** Where a cart stops beside the right-hand door. The left is the same, mirrored. */
  readonly door: { readonly x: number; readonly z: number };
  /** Middle of the floor under each crate, in the order they are filled. */
  readonly slots: readonly Vec3[];
}
/** Cabins by airframe. A craft without one carries nothing. */
export const CABINS = defineRegistry<Cabin>('cargo.cabins');

export interface HoldData {
  crates: Crate[];
  /** What is being carried in or out right now, and how far along it is, 0 to 1. */
  moving: {
    crate: number;
    way: 'in' | 'out';
    progress: number;
    /** The cart is at the other end and has to come for it first. */
    fetch: boolean;
  } | null;
  /** Where the cart was left. */
  cart: 'pile' | 'door';
}
/** What is inside a craft. */
export const Hold = defineComponent<HoldData>('cargo.hold');
export const newHold = (): HoldData => ({ crates: [], moving: null, cart: 'pile' });

/** Crates on the ground, by place. */
export const Depot = defineState<{ next: number; at: Record<string, Crate[]> }>('cargo.depot', () => ({
  next: 1,
  at: {},
}));

export const depot = (world: World, place: string): Crate[] => (world.state(Depot).at[place] ??= []);

/** The next free spot beside the pile: rows of three on the right of where the cart stands. */
export const freeSpot = (world: World, place: string): { x: number; z: number; heading: number } => {
  const p = world.define(PLACES, place);
  const pile = p.freight ? pileOf(p, p.freight) : { x: p.x, z: p.z, heading: p.heading };
  const c = Math.cos(pile.heading);
  const s = Math.sin(pile.heading);
  const taken = depot(world, place);
  for (let i = 0; ; i++) {
    const right = 1.42 + Math.floor(i / 3) * 1.12;
    const back = [0, -1.05, 1.05][i % 3]!;
    const x = pile.x + right * c - back * s;
    const z = pile.z + right * s + back * c;
    const free = taken.every((q) => !('x' in q.at) || Math.hypot(q.at.x - x, q.at.z - z) > 0.6);
    if (free) return { x, z, heading: pile.heading };
  }
};

export const addCrate = (world: World, place: string, c: Omit<Crate, 'id' | 'condition' | 'at'>): number => {
  const id = world.state(Depot).next++;
  const at = freeSpot(world, place);
  depot(world, place).push({ ...c, id, condition: 1, at });
  return id;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'cargo:moving': { craft: Entity; crate: number; way: 'in' | 'out'; place: string };
    'cargo:loaded': { craft: Entity; crate: number; place: string };
    'cargo:unloaded': { craft: Entity; crate: number; place: string; condition: number };
    'cargo:hurt': { craft: Entity; by: number };
  }
}
