import {
  add3,
  defineComponent,
  defineRegistry,
  dist3,
  headingToQuat,
  quatToHeading,
  rotate3,
  vec3,
  type Entity,
  type Quat,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { AIRFRAMES, Craft, Hanging } from '#features/flight/api.ts';
import { footing, Ground } from '#features/ground/api.ts';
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
  /** Something wide and thin lies across it, such as a board, and the wind gets hold of that as it does of a kite. */
  readonly sail?: Sail;
  /** It floats. */
  readonly hull?: Hull;
  /** How stiff its line is, N/m for each of its kilograms. Left out, it is a line that one can lift something with. */
  readonly stiff?: number;
  /** It is alive. No knock breaks it, and its line does not snap. */
  readonly alive?: true;
  /** Why nobody can let go of it just now, as the id of a message. */
  readonly keeps?: (world: World, load: Entity) => string | undefined;
  /** How it looks just now, if that changes. */
  readonly look?: (world: World, load: Entity) => Look;
}
/** A round or a square board that lies level: how high above the middle of the load it is, how wide, and how many square metres. */
export interface Sail {
  readonly high: number;
  readonly wide: number;
  readonly area: number;
}
/** A box without a lid, its bottom at 0 and its bow ahead. Metres. The ring of its line lies on its deck. */
export interface Hull {
  readonly wide: number;
  readonly long: number;
  readonly deck: number;
  /** How high its sides are, and how high its bow is. */
  readonly sides: number;
  readonly bow: number;
}
/** Everything is as it was built, unless it is said here. */
export interface Look {
  /** Another part of places/slung.glb than the one that has the name of the load. */
  readonly model?: string;
  /** Where the line is made fast on that one. */
  readonly eye?: Vec3;
  /** False once somebody has taken its line off, because nobody will lift it any more. */
  readonly line?: boolean;
  /** So many times as big as it was built. */
  readonly size?: number;
  /** What moves on it, or comes and goes: parts of its model by their names. */
  readonly parts?: Readonly<Record<string, Part>>;
}
/**
 * A part of the model of a load: turned about its own x axis by so many radians, so many times as tall as it was built, or
 * not there at all.
 */
export interface Part {
  readonly turn?: number;
  readonly tall?: number;
  readonly shown?: boolean;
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
  /** Where its ring is while it hangs in no hook: somewhere on the ground, or in the hand of whoever has it. */
  ring: Vec3;
  held: boolean;
}
export const Slung = defineComponent<SlungData>('hook.slung', { needs: (s) => [LOADS, s.kind] });

/** What the river has to do with a load that has a hull. */
export interface AfloatData {
  /** Kilograms of water in it. Whoever bails it out takes them off. */
  aboard: number;
  /** How deep it lies in the water, metres, and 0 on dry land. */
  deep: number;
  /** How fast it goes through the water, ahead and to its right, m/s. */
  ahead: number;
  aside: number;
}
export const Afloat = defineComponent<AfloatData>('hook.afloat', {});

/** Where the ring lies beside a load that nobody has touched yet, in its own axes, and where else it could. */
const BESIDE = [
  ...[vec3(1.25, 0, 0.2), vec3(-1.25, 0, 0.2), vec3(0.2, 0, 1.45), vec3(-0.2, 0, -1.45)],
  ...[vec3(1.2, 0, 1), vec3(-1.2, 0, 1), vec3(1.2, 0, -1), vec3(-1.2, 0, -1)],
] as const;
/** A ring that lies further below or above the load than this went over an edge, or onto something. Metres. */
const LEVEL = 0.8;

/** Somebody lets go of the ring of a load, or a hook does. It comes to lie where one can get at it, but not on the load. */
export const dropRing = (world: World, load: Entity, from: Vec3): void => {
  const slung = world.need(load, Slung);
  const { p, q } = world.need(load, Body);
  const { line } = world.define(LOADS, slung.kind);
  const ground = world.use(Ground);
  const far = Math.hypot(from.x - p.x, from.z - p.z);
  const spots = [
    ...(far > 1 && far < line ? [from] : []),
    ...BESIDE.map((at) => add3(vec3(), rotate3(vec3(), q, at), p)),
  ].map((at) => vec3(at.x, ground.height(at.x, at.z, p.y + LEVEL), at.z));
  slung.held = false;
  slung.ring = spots.find((at) => Math.abs(at.y - p.y) < LEVEL && footing(world, at)) ?? spots[0]!;
};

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
  world.add(e, Slung, {
    ...{ kind, craft: null, condition: 1, pull: 0, low: 0, stood: 1, aloft: 0, up: false },
    ...{ ring: vec3(), held: false },
  });
  dropRing(world, e, at);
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

/** What a load takes up on the ground, seen from above. */
export const footprint = (
  world: World,
  load: Entity,
): { x: number; z: number; heading: number; wide: number; long: number } => {
  const { p, q } = world.need(load, Body);
  const { feet } = world.define(LOADS, world.need(load, Slung).kind);
  const most = (axis: 'x' | 'z'): number => 2 * Math.max(...feet.map((f) => Math.abs(f[axis])));
  return { x: p.x, z: p.z, heading: quatToHeading(q), wide: most('x'), long: most('z') };
};

const a = vec3();
const b = vec3();
/** Whether the line of a load gets as far as the hook of a craft, with so many metres to spare. */
export const reaches = (world: World, load: Entity, craft: Entity, spare = 0): boolean => {
  const what = world.define(LOADS, world.need(load, Slung).kind);
  const hook = hookOf(a, world, craft);
  return hook !== undefined && dist3(hook, eyeOf(b, what, world.need(load, Body))) <= what.line - spare;
};
/** Hangs the ring of a load into the hook of a craft. Its line has to reach that far, and the hook has to be free. */
export const hookOn = (world: World, craft: Entity, load: Entity): boolean => {
  const slung = world.need(load, Slung);
  if (slung.craft !== null || world.need(craft, Craft).wrecked || loadOf(world, craft)) return false;
  if (!reaches(world, load, craft)) return false;
  slung.craft = craft;
  slung.held = false;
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
  const from = world.has(craft, Body) ? hookOf(a, world, craft) : undefined;
  dropRing(world, load, from ?? world.need(load, Body).p);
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
    /** The pilot has tried to let go of something that nobody lets go of there. */
    'hook:kept': { craft: Entity; load: Entity; why: string };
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
