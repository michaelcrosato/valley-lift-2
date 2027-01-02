import {
  add3,
  approach,
  clamp,
  defineSim,
  dist3,
  rotate3,
  smoothstep,
  TICK,
  unrotate3,
  vec3,
  wrapAngle,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { AIRFRAMES, Craft, playerCraft, type Cabin, type CraftData } from '#features/flight/api.ts';
import {
  beside,
  engage,
  findPerson,
  halt,
  HURRY,
  letGo,
  Person,
  ROUND,
  walkTo,
  type PersonData,
  type Wall,
} from '#features/people/api.ts';
import { Body, speedAt, type BodyData } from '#features/physics/api.ts';
import { placeAt, PLACES, standAt, type Place } from '#features/places/api.ts';
import { SHAKES } from '#features/radio/api.ts';
import {
  BRITTLE,
  broken,
  cartAt,
  Carts,
  Depot,
  depot,
  freeSlot,
  freeSpot,
  Hold,
  OPEN,
  PALLET,
  trembles,
  weighHold,
  type CartData,
  type Crate,
  type HoldData,
} from './api.ts';
import { knocks, wears } from './brittle.ts';
import { along, drive, fits, roundTo, type Stop } from './cart.ts';
import { across, byDoor, byPile, lifted, round as walked, sideOf, stands } from './lift.ts';
import { slop } from './slop.ts';

/** Two people behind the cart: m/s without and with a load, and seconds to shift a crate across. One takes longer. */
const EMPTY = 2.7;
const LADEN = 2.1;
const SHIFT = 2.1;
const ALONE = 0.7;

/** The deck of the cart, and how far above the underside of a crate one gets hold of it. */
const DECK = 0.8;
const GRIPS = 0.2;

/** Nobody is anywhere else from one moment to the next: m/s and radians a second. */
const QUICKEST = 6;
const TURNS = 9;

/** Where hands go on the bar: metres behind the middle of the cart, and to either side. */
const BEHIND = 1.13;
const BESIDE = 0.29;

/** A craft that stands at a place and can be loaded. */
interface Visit {
  readonly e: Entity;
  readonly craft: CraftData;
  readonly hold: HoldData;
  readonly body: BodyData;
  readonly cabin: Cabin;
}

const atBar = (at: Stop, side: number): { x: number; z: number; heading: number } => {
  const s = Math.sin(at.heading);
  const c = Math.cos(at.heading);
  return {
    x: at.x + side * BESIDE * c - BEHIND * s,
    z: at.z + side * BESIDE * s + BEHIND * c,
    heading: at.heading,
  };
};

/** What to do next: last in, first out, and then whatever waits to go. */
const nextTask = (world: World, id: string, v: Visit, cart: CartData): CartData['task'] => {
  if (cart.crate) return cart.crate.to === id ? null : { craft: v.e, crate: cart.crate.id, way: 'in' };
  const out = v.hold.crates.findLast((c) => c.to === id);
  if (out) return { craft: v.e, crate: out.id, way: 'out' };
  const room = v.hold.crates.length < v.cabin.slots.length;
  const waiting = room ? depot(world, id).find((c) => c.ready && c.to !== id) : undefined;
  return waiting ? { craft: v.e, crate: waiting.id, way: 'in' } : null;
};

/** Who gets the crate on or off, and where they stand for it. */
interface Mover {
  readonly who: string;
  readonly at: Stop;
  /** They have it by its underside, this high up. Null is a shove from behind. */
  readonly high: number | null;
}

const mover = (world: World, id: string, cart: CartData, at: Stop, raise: number): Mover | undefined => {
  const { task, shift } = cart;
  if (shift <= 0) return undefined;
  const on = cart.crate ? 1 - across(shift) : across(shift);
  // Out of the cabin and into it, or up from the ground and down on it.
  const cabin = task !== null && (task.way === 'in') === (cart.crate !== null);
  let to: Stop;
  let high: number | null = null;
  if (cabin) {
    if (!cart.round) return undefined;
    to = byDoor(at, cart.round.craft, on);
  } else {
    const crate = cart.crate ?? depot(world, id).find((c) => c.id === task?.crate);
    if (!crate) return undefined;
    const lift = byPile(at, 'x' in crate.at ? crate.at : freeSpot(world, id), on);
    if (!lift) return undefined;
    to = lift.hands;
    high = lifted(raise, DECK, on) + GRIPS;
  }
  // Whoever has their hands on that end of the bar has the shorter way.
  const side = sideOf(at, to);
  const c = cart.crew.find((q) => q.side * side > 0) ?? cart.crew[0];
  if (!c) return undefined;
  const part = stands(shift);
  return { who: c.who, at: walked(at, atBar(at, c.side), to, part), high: part > 0.9 ? high : null };
};

/** Somebody goes where they should be, but not in one jump. */
const step = (p: PersonData, to: Stop, dt: number): void => {
  const far = Math.hypot(to.x - p.x, to.z - p.z);
  const share = far > QUICKEST * dt ? (QUICKEST * dt) / far : 1;
  p.x += (to.x - p.x) * share;
  p.z += (to.z - p.z) * share;
  p.face = to.heading;
  p.heading = wrapAngle(p.heading + clamp(wrapAngle(to.heading - p.heading), -TURNS * dt, TURNS * dt));
};

/** Calls the hands to the bar and keeps them there, or has one of them see to the crate. */
const crew = (
  world: World,
  id: string,
  { raise, hands }: { readonly raise: number; readonly hands: readonly string[] },
  cart: CartData,
  pile: Stop,
  dt: number,
): void => {
  const by = `cargo:${id}`;
  const at = cart.round ? along(cart.round, cart.u) : pile;
  const waiting = cart.u !== 0;
  // An empty cart that only has to be put away needs nobody new.
  const enough = cart.crew.length > 1 || (cart.crew.length > 0 && !cart.task && !cart.crate);
  for (const who of enough ? [] : hands) {
    if (cart.crew.some((c) => c.who === who) || cart.crew.length > 1) continue;
    const p = engage(world, who, by);
    if (!p || p.aboard) continue;
    // While it is away, stand clear of where it will come back to.
    const to = atBar(waiting ? pile : at, waiting ? -4.5 : cart.crew.length);
    if (Math.hypot(p.x - to.x, p.z - to.z) < 0.3) {
      if (!waiting) cart.crew.push({ who, side: cart.crew.length });
      continue;
    }
    const end = p.way.at(-1);
    if (!end || Math.hypot(end.x - to.x, end.z - to.z) > 0.2) walkTo(world, p, to, HURRY);
  }
  const moves = mover(world, id, cart, at, raise);
  for (const [i, c] of cart.crew.entries()) {
    const p = findPerson(world, c.who);
    if (!p) continue;
    c.side = approach(c.side, cart.crew.length === 1 ? 0 : i * 2 - 1, 0.02);
    halt(p);
    const mine = moves?.who === c.who ? moves : undefined;
    step(p, mine?.at ?? atBar(at, c.side), dt);
    const high = mine?.high ?? null;
    p.push = !mine || (high === null && stands(cart.shift) > 0.9);
    p.works = high === null ? null : { does: 'lift', high, until: world.time + 1 };
  }
};

const dismiss = (world: World, id: string, cart: CartData, who: readonly string[]): void => {
  for (const w of who) letGo(world, w, `cargo:${id}`);
  cart.crew = cart.crew.filter((c) => !who.includes(c.who));
};

/** Shifts a crate across. True when it is over. */
const shifted = (cart: CartData, dt: number): boolean => {
  cart.shift += dt / (SHIFT / (cart.crew.length > 1 ? 1 : ALONE));
  if (cart.shift < 1) return false;
  cart.shift = 0;
  return true;
};

const work = (world: World, id: string, place: Place, v: Visit | undefined, dt: number): void => {
  const { freight } = place;
  if (!freight) return;
  const cart = cartAt(world, id);
  const pile = standAt(place, freight);
  cart.u0 = cart.u;

  if (cart.task && cart.task.craft !== v?.e) {
    // It left in the middle of things. What is on the cart goes back.
    cart.task = null;
    cart.shift = 0;
  }
  if (v) {
    if (!cart.task) {
      cart.task = nextTask(world, id, v, cart);
      if (cart.task) world.emit('cargo:moving', { ...cart.task, place: id });
    }
    if (!cart.round || !fits(cart.round, v.body)) cart.round = roundTo(pile, v.body, v.cabin);
    v.craft.doors.cargo = cart.round.side;
  }

  const { task } = cart;
  const hands = [...freight.hands, ...cart.helpers];
  if (!task && !cart.crate) {
    dismiss(world, id, cart, cart.helpers);
    cart.helpers = [];
    if (cart.u === 0) {
      dismiss(world, id, cart, hands);
      return;
    }
  }
  crew(world, id, { raise: freight.raise, hands }, cart, pile, dt);
  const pushing = cart.crew.length;
  if (pushing === 0) return;
  const pace = (cart.crate ? LADEN : EMPTY) * (pushing > 1 ? 1 : ALONE);

  if (task && v && !cart.crate) {
    // Go and get it.
    if (!drive(cart, task.way === 'in' ? 'pile' : 'door', pace, dt) || !shifted(cart, dt)) return;
    const from = task.way === 'in' ? depot(world, id) : v.hold.crates;
    const i = from.findIndex((c) => c.id === task.crate);
    if (i < 0) cart.task = null;
    else cart.crate = from.splice(i, 1)[0]!;
    if (task.way === 'out') weighHold(world, v.e);
  } else if (task?.way === 'in' && v && cart.crate) {
    if (!drive(cart, 'door', pace, dt) || !shifted(cart, dt)) return;
    cart.crate.at = { slot: freeSlot(v.hold.crates) };
    v.hold.crates.push(cart.crate);
    weighHold(world, v.e);
    world.emit('cargo:loaded', { craft: v.e, crate: cart.crate.id, place: id });
    cart.crate = null;
    cart.task = null;
  } else if (cart.crate) {
    if (!drive(cart, 'pile', pace, dt) || !shifted(cart, dt)) return;
    const { crate } = cart;
    crate.at = 'x' in crate.at ? crate.at : freeSpot(world, id);
    depot(world, id).push(crate);
    if (task) {
      const { craft } = task;
      world.emit('cargo:unloaded', { craft, crate: crate.id, place: id, condition: crate.condition });
    }
    cart.crate = null;
    cart.task = null;
  } else drive(cart, 'pile', pace, dt);
};

const hands = (world: World, dt: number): void => {
  const visits = new Map<string, Visit>();
  for (const [e, craft, hold, body] of world.query(Craft, Hold, Body)) {
    craft.doors.cargo = 0;
    const { cabin } = world.define(AIRFRAMES, craft.airframe);
    const id = cabin && craft.read.landed && craft.read.landedFor > 1.2 && !craft.wrecked;
    const place = id ? placeAt(world, body.p.x, body.p.z) : undefined;
    if (cabin && place !== undefined) visits.set(place, { e, craft, hold, body, cabin });
  }
  for (const [id, place] of world.content(PLACES)) work(world, id, place, visits.get(id), dt);
};

/** How fast the floor went under each open crate a tick ago, what it has lost to this wave, and seconds since the last. */
interface Swill {
  readonly was: Vec3;
  lost: number;
  dry: number;
}
const swills = new WeakMap<Crate, Swill>();
/** No floor changes its speed by more than that in a tick, m/s. It has been put somewhere else. */
const MOVED = 6;
/** A wave that goes over the rim twice within this many seconds is one. */
const ONE = 0.45;
const at = vec3();
const now = vec3();
const felt = vec3();

/** What stands open in a cabin goes by how the floor under it moves. */
const swill = (world: World, dt: number): void => {
  const open = world.content(OPEN);
  if (open.size === 0) return;
  for (const [e, hold, craft, b] of world.query(Hold, Craft, Body))
    for (const c of hold.crates) {
      const of = open.get(c.kind);
      const slot =
        'slot' in c.at ? world.define(AIRFRAMES, craft.airframe).cabin?.slots[c.at.slot] : undefined;
      if (!of || !slot) continue;
      add3(at, rotate3(at, b.q, slot), b.p);
      speedAt(now, b, at);
      let s = swills.get(c);
      if (!s || dist3(s.was, now) > MOVED) swills.set(c, (s = { was: { ...now }, lost: 0, dry: 0 }));
      const push = vec3((now.x - s.was.x) / TICK, (now.y - s.was.y) / TICK + 9.81, (now.z - s.was.z) / TICK);
      Object.assign(s.was, now);
      c.wave ??= { x: 0, z: 0, vx: 0, vz: 0 };
      const lost = slop(of, c.wave, c.condition, unrotate3(felt, b.q, push), dt);
      c.condition -= lost;
      s.lost += lost;
      s.dry = lost > 0 ? 0 : s.dry + dt;
      if (s.lost > 0 && s.dry > ONE) {
        world.emit('cargo:spilt', { craft: e, crate: c.id, lost: s.lost, left: c.condition });
        s.lost = 0;
      }
    }
};

/** Every pane of glass in a craft has been through so much more, and some of them have had enough. */
const wear = (world: World, e: Entity, by: number): void => {
  const kinds = world.content(BRITTLE);
  for (const c of world.get(e, Hold)?.crates ?? []) {
    const holds = kinds.get(c.kind)?.holds;
    if (holds === undefined || by <= 0) continue;
    const before = Math.round(c.condition * holds);
    c.worn = (c.worn ?? 0) + by;
    const left = broken(c, holds).filter((b) => !b).length;
    if (left >= before) continue;
    c.condition = left / holds;
    for (let n = before - 1; n >= left; n--)
      world.emit('cargo:broken', { craft: e, crate: c.id, kind: c.kind, left: n });
  }
};

/** What is brittle goes by how the floor shakes. */
const rattle = (world: World, dt: number): void => {
  if (world.content(BRITTLE).size === 0) return;
  for (const [e, , craft] of world.query(Hold, Craft)) wear(world, e, wears(trembles(craft.read)) * dt);
};

const jolt = (world: World, e: Entity, force: number): void => {
  if (force <= 0) return;
  const things: { readonly fragile: number; condition: number }[] = [...(world.get(e, Hold)?.crates ?? [])];
  for (const [, p] of world.query(Person)) if (p.aboard?.craft === e && p.holds) things.push(p.holds);
  let worst = 0;
  for (const c of things) {
    const by = force * c.fragile;
    c.condition = clamp(c.condition - by, 0, 1);
    worst = Math.max(worst, by);
  }
  if (worst > 0.01) world.emit('cargo:hurt', { craft: e, by: worst });
};

export default defineSim({
  id: 'cargo',
  requires: ['flight', 'places', 'people', 'radio'],
  components: [Hold],
  states: [Depot, Carts],
  content: [
    // Forty spoons, in a pot that is a good foot wide.
    OPEN.entry('soup', { half: 0.15, deep: 0.2, rim: 0.03, holds: 40, of: 'cargo.spoons' }),
    // Whoever sits beside you gets the same knocks as a crate does.
    SHAKES.entry('cargo', (world, who) => {
      const you = playerCraft(world);
      return you && beside(who)(world) ? trembles(you.craft.read) : 0;
    }),
    // Nobody walks through what stands beside the cart.
    ROUND.entry('cargo', (world, from) => {
      const out: Wall[] = [];
      for (const list of Object.values(world.state(Depot).at))
        for (const { at: p } of list)
          if ('x' in p && Math.hypot(p.x - from.x, p.z - from.z) < 60) out.push({ ...p, ...PALLET });
      return out;
    }),
    // Between the door and the cart, so both are in the picture.
    SIGHTS.entry('cargo', (world, craft) => {
      const cart = Object.values(world.state(Carts)).find((c) => c.task?.craft === craft);
      if (!cart?.round) return undefined;
      const { door } = cart.round;
      const at = along(cart.round, cart.u);
      return { x: (at.x + door.x) / 2, z: (at.z + door.z) / 2 };
    }),
  ],
  systems: [
    { id: 'cargo.hands', phase: 'react', after: ['flight.readings', 'people.walk'], run: hands },
    { id: 'cargo.swill', phase: 'react', after: ['cargo.hands'], run: swill },
    { id: 'cargo.rattle', phase: 'react', after: ['cargo.hands'], run: rattle },
  ],
  on: {
    'flight:touchdown'({ craft, speed, drift }, world) {
      // A firm landing rattles glass. A hard one breaks it.
      jolt(world, craft, smoothstep(1.7, 6, speed) * 0.9 + smoothstep(4, 12, drift) * 0.4);
      wear(world, craft, knocks(speed + 0.3 * drift));
    },
    'flight:crash'({ craft }, world) {
      jolt(world, craft, 1);
      wear(world, craft, 1000);
    },
  },
});
