import RAPIER from '@dimforge/rapier3d-compat';
import { copy3, copyQ, defineSim, set3, TICK, type Entity, type World } from '#kernel/index.ts';
import { Body, Physics, SHAPES, SOLID_BITS, type BodyData, type SolidKind } from './api.ts';

interface Tie {
  readonly body: RAPIER.RigidBody;
  /** The weight the engine was last told about. */
  mass: number;
  comY: number;
  comZ: number;
}

/** Membership in the high half, what it meets in the low half. */
const groups = (member: number, meets: number): number => ((member << 16) | meets) >>> 0;
const EVERYTHING = 0xffff;
/** For asking about whatever is fixed and stands on the ground. */
const THINGS = groups(EVERYTHING, SOLID_BITS.building | SOLID_BITS.prop | SOLID_BITS.tree);
/** For asking about what people have built. */
const BUILT = groups(EVERYTHING, SOLID_BITS.building | SOLID_BITS.prop);

/** Slowest change of speed worth telling anyone about, in m/s. */
const QUIET = 0.45;

/**
 * The engine, once it is there. Two games that start at the same moment must share one: asked twice before it has loaded,
 * it loads twice, and what one copy has made the other then destroys.
 */
let ready: Promise<void> | undefined;

export default defineSim({
  id: 'physics',
  components: [Body],
  async setup(world) {
    await (ready ??= RAPIER.init());
    const r = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    r.timestep = TICK;
    const kinds = new Map<number, SolidKind>();
    const events = new RAPIER.EventQueue(true);
    const ties = new Map<Entity, Tie>();
    const owners = new Map<number, Entity>();
    live.set(world, { r, events, ties, owners, kinds });

    world.provide(Physics, {
      rapier: RAPIER,
      addSolid(kind, shapes) {
        const made = shapes.map((s) => {
          const c = r.createCollider(s.setCollisionGroups(groups(SOLID_BITS[kind], EVERYTHING)));
          kinds.set(c.handle, kind);
          return c;
        });
        return () => {
          for (const c of made) {
            kinds.delete(c.handle);
            r.removeCollider(c, false);
          }
        };
      },
      discHits(at, q, radius, thickness) {
        const hit = r.intersectionWithShape(
          at,
          q,
          new RAPIER.Cylinder(thickness / 2, radius),
          undefined,
          THINGS,
        );
        return hit ? (kinds.get(hit.handle) ?? 'prop') : undefined;
      },
      clear: (at, radius) =>
        r.intersectionWithShape(at, NO_TURN, new RAPIER.Ball(radius), undefined, THINGS) === null,
      sight(from, to) {
        const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
        return r.castRay(new RAPIER.Ray(from, way), 1, true, undefined, BUILT)?.timeOfImpact ?? 1;
      },
    });
  },
  systems: [{ id: 'physics.move', phase: 'move', run: (world) => move(world) }],
});

interface Live {
  readonly r: RAPIER.World;
  readonly events: RAPIER.EventQueue;
  readonly ties: Map<Entity, Tie>;
  /** Collider handle to the entity it belongs to. */
  readonly owners: Map<number, Entity>;
  readonly kinds: Map<number, SolidKind>;
}
const live = new WeakMap<World, Live>();

const NO_TURN = { x: 0, y: 0, z: 0, w: 1 };

const weigh = (t: Tie, b: BodyData): void => {
  if (t.mass === b.mass && t.comY === b.com.y && t.comZ === b.com.z) return;
  t.mass = b.mass;
  t.comY = b.com.y;
  t.comZ = b.com.z;
  t.body.setAdditionalMassProperties(b.mass, b.com, b.inertia, NO_TURN, true);
};

const bind = (l: Live, world: World, e: Entity, b: BodyData): Tie => {
  const body = l.r.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(b.p.x, b.p.y, b.p.z)
      .setRotation(b.q)
      .setCanSleep(false)
      .setCcdEnabled(true),
  );
  for (const d of world.define(SHAPES, b.shape)(RAPIER)) {
    const c = l.r.createCollider(
      d
        .setDensity(0)
        .setCollisionGroups(groups(SOLID_BITS.moving, EVERYTHING))
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold((b.mass * QUIET) / TICK),
      body,
    );
    l.owners.set(c.handle, e);
  }
  const t: Tie = { body, mass: NaN, comY: NaN, comZ: NaN };
  l.ties.set(e, t);
  return t;
};

const move = (world: World): void => {
  const l = live.get(world)!;
  for (const [e, t] of l.ties)
    if (!world.has(e, Body)) {
      for (let i = 0; i < t.body.numColliders(); i++) l.owners.delete(t.body.collider(i).handle);
      l.r.removeRigidBody(t.body);
      l.ties.delete(e);
    }

  for (const [e, b] of world.query(Body)) {
    const t = l.ties.get(e) ?? bind(l, world, e, b);
    weigh(t, b);
    // The component is the truth. Writing it back each tick is what lets a feature move a body, and a save restore it.
    t.body.setTranslation(b.p, false);
    t.body.setRotation(b.q, false);
    t.body.setLinvel(b.v, false);
    t.body.setAngvel(b.w, true);
    t.body.resetForces(false);
    t.body.addForce(b.f, true);
    t.body.resetTorques(false);
    t.body.addTorque(b.t, true);
    set3(b.f, 0, 0, 0);
    set3(b.t, 0, 0, 0);
    copy3(b.p0, b.p);
    copyQ(b.q0, b.q);
  }

  l.r.step(l.events);

  for (const [e, b] of world.query(Body)) {
    const { body } = l.ties.get(e)!;
    body.translation(b.p);
    body.rotation(b.q);
    body.linvel(b.v);
    body.angvel(b.w);
  }

  l.events.drainContactForceEvents((c) => {
    const one = l.owners.get(c.collider1());
    const two = l.owners.get(c.collider2());
    const push = c.totalForceMagnitude() * TICK;
    if (one !== undefined)
      world.emit('physics:hit', {
        entity: one,
        against: two !== undefined ? 'moving' : (l.kinds.get(c.collider2()) ?? 'ground'),
        speed: push / world.need(one, Body).mass,
      });
    if (two !== undefined)
      world.emit('physics:hit', {
        entity: two,
        against: one !== undefined ? 'moving' : (l.kinds.get(c.collider1()) ?? 'ground'),
        speed: push / world.need(two, Body).mass,
      });
  });
};
