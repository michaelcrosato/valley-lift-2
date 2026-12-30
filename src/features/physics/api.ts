import type RAPIER from '@dimforge/rapier3d-compat';
import {
  add3,
  cross3,
  defineComponent,
  defineRegistry,
  defineService,
  lerp3,
  nlerpQ,
  quat,
  rotate3,
  set3,
  sub3,
  vec3,
  type Entity,
  type Quat,
  type Vec3,
} from '#kernel/index.ts';

export type Rapier = typeof RAPIER;
export type ColliderDesc = RAPIER.ColliderDesc;

/** Something that moves and has weight. Features push it; the physics feature moves it. */
export interface BodyData {
  /** What it collides as: a name in SHAPES. */
  shape: string;
  /** Position and direction of its origin, in world axes. */
  p: Vec3;
  q: Quat;
  /** Speed of its centre of mass, and spin in radians a second, in world axes. */
  v: Vec3;
  w: Vec3;
  /** Where it was a tick ago, so the picture can blend between the two. */
  p0: Vec3;
  q0: Quat;
  mass: number;
  /** Centre of mass, and resistance to turning about its own x, y and z axes. */
  com: Vec3;
  inertia: Vec3;
  /** Force and torque about the centre of mass gathered so far this tick, in world axes. */
  f: Vec3;
  t: Vec3;
}

export const Body = defineComponent<BodyData>('physics.body', { needs: (b) => [SHAPES, b.shape] });

/** Where a body is between the last two ticks. `alpha` comes with every frame. */
export const between = (b: Readonly<BodyData>, alpha: number, p: Vec3, q: Quat): void => {
  lerp3(p, b.p0, b.p, alpha);
  nlerpQ(q, b.q0, b.q, alpha);
};

export const makeBody = (o: Pick<BodyData, 'shape' | 'mass' | 'inertia'> & Partial<BodyData>): BodyData => ({
  com: vec3(),
  v: vec3(),
  w: vec3(),
  f: vec3(),
  t: vec3(),
  ...o,
  p: { ...(o.p ?? vec3()) },
  q: { ...(o.q ?? quat()) },
  p0: { ...(o.p ?? vec3()) },
  q0: { ...(o.q ?? quat()) },
});

/** Colliders in the body's own axes. Weight comes from the body, not from these. */
export type ShapeMaker = (r: Rapier) => ColliderDesc[];
export const SHAPES = defineRegistry<ShapeMaker>('physics.shapes');

/** What a fixed thing is, for deciding what a hit sounds like and how bad it is. */
export type SolidKind = 'ground' | 'tree' | 'building' | 'prop';
/** Which fixed things a query should look at. */
export const SOLID_BITS: Record<SolidKind | 'moving', number> = {
  ground: 1,
  tree: 2,
  building: 4,
  prop: 8,
  moving: 16,
};

export interface PhysicsService {
  readonly rapier: Rapier;
  /** Puts something fixed in the world. Returns a way to take it out again. */
  addSolid(kind: SolidKind, shapes: readonly ColliderDesc[]): () => void;
  /** Whether a flat disc touches anything fixed other than the ground. For rotors. */
  discHits(at: Vec3, q: Quat, radius: number, thickness: number): SolidKind | undefined;
  /** Whether there is nothing fixed but the ground within so many metres of a spot. */
  clear(at: Vec3, radius: number): boolean;
  /**
   * How far one sees from one spot towards another before a house, a tent or a wall is in the way, as a share of the way:
   * 1 is all of it. Trees and the ground do not count.
   */
  sight(from: Readonly<Vec3>, to: Readonly<Vec3>): number;
}
export const Physics = defineService<PhysicsService>('physics');

const arm = vec3();
const twist = vec3();
const com = vec3();

/** Where the centre of mass is in the world. */
export const centreOf = (out: Vec3, b: BodyData): Vec3 => add3(out, rotate3(out, b.q, b.com), b.p);

/** Pushes with a force in newtons at a place in the world, for this tick only. */
export const push = (b: BodyData, force: Vec3, at: Vec3): void => {
  add3(b.f, b.f, force);
  cross3(twist, sub3(arm, at, centreOf(com, b)), force);
  add3(b.t, b.t, twist);
};

/** Turns with a torque in newton metres, in world axes, for this tick only. */
export const turn = (b: BodyData, torque: Vec3): void => {
  add3(b.t, b.t, torque);
};

/** How fast a place on the body moves. */
export const speedAt = (out: Vec3, b: BodyData, at: Vec3): Vec3 => {
  sub3(arm, at, centreOf(com, b));
  cross3(twist, b.w, arm);
  return add3(out, b.v, twist);
};

/** Moves a body somewhere at once, at rest. */
export const placeBody = (b: BodyData, p: Vec3, q: Quat): void => {
  set3(b.p, p.x, p.y, p.z);
  Object.assign(b.q, q);
  Object.assign(b.p0, b.p);
  Object.assign(b.q0, b.q);
  set3(b.v, 0, 0, 0);
  set3(b.w, 0, 0, 0);
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** A moving thing struck something hard enough to change its speed by `speed` metres a second. */
    'physics:hit': { entity: Entity; against: SolidKind | 'moving'; speed: number };
  }
}
