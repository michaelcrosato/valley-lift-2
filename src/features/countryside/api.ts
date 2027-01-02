import { defineService, defineState, type Entity, type World } from '#kernel/index.ts';
import { eachNear, FARM_KINDS, FARM_STRIDE, type Farm, type FarmKind } from '#world/farm.ts';

/** What people lay over a haycock to keep the rain off. */
export const COVERS = ['hat', 'sheet'] as const;
export type Cover = (typeof COVERS)[number];

export interface CountrysideService {
  /** Walls, fences, barns and hay: everything people have put on the land. */
  readonly farm: Farm;
  /** How much is left of each of them, 1 for whole, in the order of the list. Only what is SOFT ever changes. */
  readonly left: Float32Array;
  /** What lies over each of them: 0 for nothing, 1 for the first of the COVERS, and so on. */
  readonly over: Uint8Array;
  /** 1 for hay that has been rained on and will not dry where it hangs. */
  readonly spoilt: Uint8Array;
  /** Goes up whenever something in these changes. */
  changes: number;
}
export const Countryside = defineService<CountrysideService>('countryside');

/** Something that gives way instead of standing in the way. */
export interface Soft {
  /** Metres tall, and from its middle to its edge. */
  readonly tall: number;
  readonly wide: number;
  /** What a helicopter has to push aside, kg. */
  readonly mass: number;
  /** The wind it stands, in m/s, and how quickly it goes in a stronger one. */
  readonly stands: number;
  readonly gives: number;
  /** With less than this left it all comes down. */
  readonly falls: number;
}
export const SOFT: Partial<Record<FarmKind, Soft>> = {
  haycock: { tall: 2.1, wide: 0.75, mass: 70, stands: 4, gives: 0.02, falls: 0.04 },
  stook: { tall: 1.65, wide: 0.6, mass: 45, stands: 4.5, gives: 0.03, falls: 0.5 },
  scarecrow: { tall: 1.95, wide: 0.35, mass: 12, stands: 6, gives: 0.07, falls: 0.5 },
};

/**
 * What a rotor or a pair of skids has been at: how much is left, by where it stands. Whatever is not here is whole.
 * `ruined` counts what you have brought down altogether.
 */
export const Loose = defineState<{ readonly left: Record<string, number>; ruined: number }>(
  'countryside.loose',
  () => ({ left: {}, ruined: 0 }),
);

/** What people have laid over the hay, and which of it the rain has spoilt: by where it stands, as in `Loose`. */
export const Kept = defineState<{ readonly over: Record<string, Cover>; readonly spoilt: Record<string, 1> }>(
  'countryside.kept',
  () => ({ over: {}, spoilt: {} }),
);

/** The name something soft is saved under. */
export const nameOf = (t: Float32Array, o: number): string => `${Math.round(t[o]!)},${Math.round(t[o + 2]!)}`;

/** A haycock, and its number in the list of everything on the land. */
export interface Haycock {
  readonly i: number;
  readonly x: number;
  readonly z: number;
}
/** All haycocks this close to a spot, whether there is anything left of them or not. */
export const haycocks = (world: World, x: number, z: number, reach: number): Haycock[] => {
  const found: Haycock[] = [];
  eachNear(world.use(Countryside).farm, x, z, reach, (t, o) => {
    const [hx, hz] = [t[o]!, t[o + 2]!];
    if (FARM_KINDS[t[o + 3]!] === 'haycock' && Math.hypot(hx - x, hz - z) < reach)
      found.push({ i: o / FARM_STRIDE, x: hx, z: hz });
  });
  return found;
};

/** The first of a kind there is, and which way it is turned about the vertical. For those of which there is only one. */
export const thingOf = (
  world: World,
  kind: FarmKind,
):
  | {
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly heading: number;
      readonly scale: number;
    }
  | undefined => {
  const t = world.use(Countryside).farm.things;
  const k = FARM_KINDS.indexOf(kind);
  for (let o = 0; o < t.length; o += FARM_STRIDE)
    if (t[o + 3] === k)
      return { x: t[o]!, y: t[o + 1]!, z: t[o + 2]!, heading: -t[o + 4]!, scale: t[o + 5]! };
  return undefined;
};

/** Lays something over a haycock, or takes it off again. */
export const cover = (world: World, i: number, what: Cover | null): void => {
  const c = world.use(Countryside);
  const { over } = world.state(Kept);
  const name = nameOf(c.farm.things, i * FARM_STRIDE);
  if (what) over[name] = what;
  else Reflect.deleteProperty(over, name);
  c.over[i] = what ? COVERS.indexOf(what) + 1 : 0;
  c.changes++;
  if (what) {
    const [x = 0, y = 0, z = 0] = c.farm.things.subarray(i * FARM_STRIDE);
    world.emit('countryside:covered', { what, i, x, y, z });
  }
};
/** The rain has got into it. */
export const spoil = (world: World, i: number): void => {
  const c = world.use(Countryside);
  world.state(Kept).spoilt[nameOf(c.farm.things, i * FARM_STRIDE)] = 1;
  c.spoilt[i] = 1;
  c.changes++;
};
/** Somebody has put it up again: whole, dry, and with nothing over it. */
export const renew = (world: World, i: number): void => {
  const c = world.use(Countryside);
  const name = nameOf(c.farm.things, i * FARM_STRIDE);
  Reflect.deleteProperty(world.state(Loose).left, name);
  Reflect.deleteProperty(world.state(Kept).spoilt, name);
  c.left[i] = 1;
  c.spoilt[i] = 0;
  cover(world, i, null);
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has laid something over a haycock. */
    'countryside:covered': { what: Cover; i: number; x: number; y: number; z: number };
    /** A rotor has blown off what lay over it, or a helicopter has run into it. */
    'countryside:bared': { craft: Entity; what: Cover; i: number; x: number; y: number; z: number };
    /** Hay comes loose: `lost` is how much of a whole one just went. `hit` means that a helicopter ran into it. */
    'countryside:loose': {
      craft: Entity;
      what: FarmKind;
      x: number;
      y: number;
      z: number;
      lost: number;
      hit: boolean;
    };
    /** One is down, and somebody’s work with it. `count` is how many that makes. */
    'countryside:ruined': { craft: Entity; what: FarmKind; x: number; z: number; count: number };
  }
}
