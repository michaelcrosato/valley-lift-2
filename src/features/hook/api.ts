import {
  add3,
  defineComponent,
  defineRegistry,
  dist3,
  headingToQuat,
  rotate3,
  vec3,
  type Entity,
  type Quat,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { AIRFRAMES, Craft, Hanging } from '#features/flight/api.ts';
import { Body, makeBody, type BodyData, type SolidKind } from '#features/physics/api.ts';

/** Something that can hang on a line under a helicopter. */
export interface Load {
  readonly mass: number;
  /** How hard it is to turn about its own axes, and where its weight sits. */
  readonly inertia: Vec3;
  readonly com?: Vec3;
  /** What it collides as: a name in SHAPES. */
  readonly shape: string;
  /** What it stands on: spots in its own axes. */
  readonly feet: readonly Vec3[];
  /** Where the line is made fast on it, and how many metres of line there are from there to its ring. */
  readonly eye: Vec3;
  readonly line: number;
  /** Square metres that the air pushes on. */
  readonly drag: number;
}
export const LOADS = defineRegistry<Load>('hook.loads');

/**
 * A load and its line. The line belongs to the load: its ring is hung into the hook of a helicopter, and when the hook
 * opens, all of it drops.
 */
export interface SlungData {
  /** One of the LOADS. */
  kind: string;
  /** The helicopter it hangs from. */
  craft: Entity | null;
  /** 1 is as good as new, 0 is broken. */
  condition: number;
  /** What the line carries, N. */
  pull: number;
  /** Metres of clear air under it. */
  low: number;
  /** Seconds it has been standing, or in the air. */
  stood: number;
  aloft: number;
  /** It has been lifted, and has not stood anywhere since. */
  up: boolean;
}
export const Slung = defineComponent<SlungData>('hook.slung');

/** Puts a load somewhere. `at` is where its middle is. */
export const addLoad = (world: World, kind: string, at: Vec3, heading = 0): Entity => {
  const { mass, inertia, com, shape } = world.define(LOADS, kind);
  const e = world.spawn();
  world.add(
    e,
    Body,
    makeBody({
      shape,
      mass,
      inertia: { ...inertia },
      com: { ...(com ?? vec3()) },
      p: at,
      q: headingToQuat(heading),
    }),
  );
  world.add(e, Slung, { kind, craft: null, condition: 1, pull: 0, low: 0, stood: 1, aloft: 0, up: false });
  return e;
};

/** Where the line is made fast on a load, in the world. */
export const eyeOf = (out: Vec3, l: Load, b: Pick<BodyData, 'p' | 'q'>): Vec3 =>
  add3(out, rotate3(out, b.q, l.eye), b.p);
/** Where the hook of a craft is, in the world. One without a hook has none. */
export const hookOf = (
  out: Vec3,
  world: World,
  craft: Entity,
  at: { readonly p: Vec3; readonly q: Quat } = world.need(craft, Body),
): Vec3 | undefined => {
  const { hook } = world.define(AIRFRAMES, world.need(craft, Craft).airframe);
  return hook && add3(out, rotate3(out, at.q, hook), at.p);
};

/** What hangs on the hook of a craft, or lies on the ground with its ring in it. */
export const loadOf = (world: World, craft: Entity): { entity: Entity; slung: SlungData } | undefined => {
  for (const [entity, slung] of world.query(Slung)) if (slung.craft === craft) return { entity, slung };
  return undefined;
};

const a = vec3();
const b = vec3();
/** Hangs the ring of a load into the hook of a craft. Its line has to reach that far, and the hook has to be free. */
export const hookOn = (world: World, craft: Entity, load: Entity): boolean => {
  const slung = world.need(load, Slung);
  const what = world.define(LOADS, slung.kind);
  const hook = hookOf(a, world, craft);
  if (!hook || slung.craft !== null || world.need(craft, Craft).wrecked || loadOf(world, craft)) return false;
  if (dist3(hook, eyeOf(b, what, world.need(load, Body))) > what.line) return false;
  slung.craft = craft;
  world.emit('hook:hooked', { craft, load });
  return true;
};

export type Freed = 'hand' | 'snapped' | 'wreck';
/** Opens the hook. The line and what is on it drop. */
export const free = (world: World, load: Entity, how: Freed): void => {
  const slung = world.get(load, Slung);
  if (!slung || slung.craft === null) return;
  const { craft } = slung;
  slung.craft = null;
  slung.pull = 0;
  world.remove(craft, Hanging);
  world.emit('hook:freed', { craft, load, how, high: slung.low });
};

/** Something happened to a load. Never set its condition yourself. */
export const hurtLoad = (world: World, load: Entity, amount: number): void => {
  const slung = world.get(load, Slung);
  if (!slung || slung.condition <= 0 || amount <= 0) return;
  slung.condition = Math.max(0, slung.condition - amount);
  world.emit('hook:hurt', { load, amount, condition: slung.condition });
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The ring of a load went into the hook of a craft, and out of it again, so many metres above the ground. */
    'hook:hooked': { craft: Entity; load: Entity };
    'hook:freed': { craft: Entity; load: Entity; how: Freed; high: number };
    /** The line went taut, with how hard a jerk, m/s. */
    'hook:taut': { craft: Entity; load: Entity; speed: number };
    /** A load came off the ground, and stood again. */
    'hook:lifted': { craft: Entity; load: Entity };
    'hook:set': { load: Entity; x: number; y: number; z: number };
    /** It struck something. */
    'hook:struck': { load: Entity; against: SolidKind | 'moving'; speed: number };
    'hook:hurt': { load: Entity; amount: number; condition: number };
  }
  interface GameCommands {
    /** Opens the hook of the craft the player flies. */
    'hook:free': Record<string, never>;
  }
}
