import {
  clamp,
  defineComponent,
  defineRegistry,
  defineState,
  type Entity,
  type World,
} from '#kernel/index.ts';
import { carry, Craft } from '#features/flight/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import type { Round } from './cart.ts';
import type { Brittle } from './brittle.ts';
import type { Open, Wave } from './slop.ts';

export { BEARS, broken, trembles, type Brittle } from './brittle.ts';
export { above, type Open, type Wave } from './slop.ts';

/** One thing to carry. */
export interface Crate {
  readonly id: number;
  /** What it is called: message `cargo.<kind>`. */
  readonly kind: string;
  /** What it looks like, if that is not the model called like its kind: a bigger pile of the same. */
  readonly look?: string;
  readonly mass: number;
  /** How easily it breaks. 0 is sand, 1 is glass. */
  readonly fragile: number;
  /** 1 is as packed, 0 is ruined. */
  condition: number;
  /** Place it has to go to. */
  readonly to: string;
  /** False while it has to stay where it is: nobody has said yes to the job yet. */
  ready: boolean;
  /** Where it stands on the ground, or which space in the cabin it takes. */
  at: { readonly x: number; readonly z: number; readonly heading: number } | { readonly slot: number };
  /** In the air, what is in something OPEN does not lie still. */
  wave?: Wave;
  /** What something BRITTLE has been through so far. Each piece in it stands so much, and then it breaks. */
  worn?: number;
  /** Somebody works with what is in it, where it was put down, and clears it away when they are done. */
  kept?: true;
}

/** One of those, and what people count in it: a full one `holds` so many of something, `of` which is a message id with `n`. */
export interface Vessel extends Open {
  readonly holds: number;
  readonly of: string;
  /** Without any lid one looks into it: what colour it is in there, and how high its bottom is above where it stands. */
  readonly bare?: { readonly colour: string; readonly bottom: number };
}
/** Which kinds of crate are open at the top. What is left in one is its `condition`. */
export const OPEN = defineRegistry<Vessel>('cargo.open');
/**
 * Which kinds of crate are full of something that breaks piece by piece when it is shaken. People count those too. Such a
 * crate is not `fragile`: a hard landing breaks some of them, and not a little of all of them.
 */
export const BRITTLE = defineRegistry<Brittle>('cargo.brittle');
/** How many of them are left in there. */
export const leftIn = (world: World, { kind, condition }: Pick<Crate, 'kind' | 'condition'>): number =>
  Math.round(condition * ((world.content(OPEN).get(kind) ?? world.content(BRITTLE).get(kind))?.holds ?? 0));

/** Somebody takes one out. */
export const takeOne = (world: World, crate: Crate): void => {
  const holds = (world.content(OPEN).get(crate.kind) ?? world.content(BRITTLE).get(crate.kind))?.holds;
  if (holds !== undefined) crate.condition = clamp((leftIn(world, crate) - 1) / holds, 0, 1);
};

/** What is inside a craft. */
export interface HoldData {
  crates: Crate[];
}
export const Hold = defineComponent<HoldData>('cargo.hold');
export const newHold = (): HoldData => ({ crates: [] });

/** A place's hand cart, and what is being done with it. */
export interface CartData {
  /** The way it goes, worked out for the craft that stands there. Kept until it is back at the pile. */
  round: Round | null;
  /** How far round it is: 0 at the pile, 1 at the door, 2 at the pile again. And where that was a tick ago. */
  u: number;
  u0: number;
  /** m/s. */
  v: number;
  /** What is on it. */
  crate: Crate | null;
  /** Which crate it goes for, or is taking somewhere. */
  task: { readonly craft: Entity; readonly crate: number; readonly way: 'in' | 'out' } | null;
  /** How far a crate has been shifted on or off, 0 to 1. */
  shift: number;
  /** Who has their hands on the bar, and how far to the side: -1 left, 1 right. */
  crew: { readonly who: string; side: number }[];
  /** People who are passing through and lend a hand. */
  helpers: string[];
}
export const Carts = defineState<Record<string, CartData>>('cargo.carts', () => ({}));

export const cartAt = (world: World, place: string): CartData =>
  (world.state(Carts)[place] ??= {
    round: null,
    u: 0,
    u0: 0,
    v: 0,
    crate: null,
    task: null,
    shift: 0,
    crew: [],
    helpers: [],
  });

/** Has somebody help with the cart until there is nothing more to load. */
export const lendHand = (world: World, place: string, who: string): void => {
  const { helpers } = cartAt(world, place);
  if (!helpers.includes(who)) helpers.push(who);
};

/** How far the crate that is being moved at a place has got, 0 to 1. */
export const underway = (world: World, place: string): number => {
  const { task, crate, u, shift } = cartAt(world, place);
  if (!task) return 0;
  // First the cart comes for it, then it takes it across.
  const done = task.way === 'in' ? u : u === 0 ? 1 : u - 1;
  if (!crate) return 0.3 * (task.way === 'in' ? (u === 0 ? 1 : u - 1) : u) + 0.1 * shift;
  return 0.4 + 0.5 * done + 0.1 * shift;
};

/** Crates on the ground, by place. */
export const Depot = defineState<{ next: number; at: Record<string, Crate[]> }>('cargo.depot', () => ({
  next: 1,
  at: {},
}));

export const depot = (world: World, place: string): Crate[] => (world.state(Depot).at[place] ??= []);

/** The next free spot beside the pile: rows of three on the right of where the cart stands. */
export const freeSpot = (world: World, place: string): { x: number; z: number; heading: number } => {
  const p = world.define(PLACES, place);
  const pile = standAt(p, p.freight ?? { x: 0, z: 0, turn: 0 });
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

/** The first space in a cabin that nothing stands in. */
export const freeSlot = (crates: readonly { at: object }[]): number => {
  const taken = new Set(crates.map((c) => ('slot' in c.at ? c.at.slot : -1)));
  let i = 0;
  while (taken.has(i)) i++;
  return i;
};

/** What a crate takes up on the ground, metres. */
export const PALLET = { wide: 0.98, long: 0.84 } as const;

/** Takes crates out of the world, wherever they are. */
export const removeCrates = (world: World, ids: readonly number[]): void => {
  const kept = (c: Crate): boolean => !ids.includes(c.id);
  const { at } = world.state(Depot);
  for (const [place, list] of Object.entries(at)) at[place] = list.filter(kept);
  for (const cart of Object.values(world.state(Carts))) {
    if (cart.crate && !kept(cart.crate)) cart.crate = null;
    if (cart.task && ids.includes(cart.task.crate)) cart.task = null;
  }
  for (const [e, hold] of world.query(Hold)) {
    hold.crates = hold.crates.filter(kept);
    weighHold(world, e);
  }
};

/** Somebody takes a crate out of a craft by hand, where there is no cart, and it is theirs. */
export const takeOut = (world: World, craft: Entity, id: number, place: string): void => {
  const c = world.get(craft, Hold)?.crates.find((q) => q.id === id);
  if (!c) return;
  removeCrates(world, [id]);
  world.emit('cargo:unloaded', { craft, crate: id, place, condition: c.condition });
};

/** Where the load sits, metres behind the mast. */
const FLOOR = -0.35;

/** Tells a craft how much the crates in it weigh. */
export const weighHold = (world: World, e: Entity): void => {
  const craft = world.get(e, Craft);
  const hold = world.get(e, Hold);
  if (craft && hold)
    carry(
      craft,
      'cargo',
      hold.crates.reduce((n, c) => n + c.mass, 0),
      FLOOR,
    );
};

export const addCrate = (world: World, place: string, c: Omit<Crate, 'id' | 'condition' | 'at'>): number => {
  const id = world.state(Depot).next++;
  const at = freeSpot(world, place);
  depot(world, place).push({ ...c, id, condition: 1, at });
  return id;
};

/** These may be loaded now. */
export const release = (world: World, ids: readonly number[]): void => {
  for (const list of Object.values(world.state(Depot).at))
    for (const c of list) if (ids.includes(c.id)) c.ready = true;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'cargo:moving': { craft: Entity; crate: number; way: 'in' | 'out'; place: string };
    'cargo:loaded': { craft: Entity; crate: number; place: string };
    'cargo:unloaded': { craft: Entity; crate: number; place: string; condition: number };
    'cargo:hurt': { craft: Entity; by: number };
    /** A wave has gone over the rim of something open: that much of it, and so much is left now. Both 0 to 1. */
    'cargo:spilt': { craft: Entity; crate: number; lost: number; left: number };
    /** One piece of something brittle has gone, and so many are left in that crate. */
    'cargo:broken': { craft: Entity; crate: number; kind: string; left: number };
  }
}
