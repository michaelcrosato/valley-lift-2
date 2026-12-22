import { clamp, defineSim, smoothstep, type Entity, type World } from '#kernel/index.ts';
import { Craft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt, PLACES } from '#features/places/api.ts';
import { CABINS, Depot, depot, freeSpot, Hold } from './api.ts';
import { pileOf, roundTo, trip } from './cart.ts';

/** Where the load sits, metres behind the mast. */
const FLOOR = -0.35;

const hands = (world: World, dt: number): void => {
  for (const [e, craft, hold, body] of [...world.query(Craft, Hold, Body)]) {
    const place = placeAt(world, body.p.x, body.p.z);
    const here = place === undefined ? undefined : world.define(PLACES, place);
    const cabin = world.content(CABINS).get(craft.airframe);
    const ready = craft.read.landed && craft.read.landedFor > 1.2 && !craft.wrecked;
    if (place === undefined || !here?.freight || !cabin || !ready) {
      // Took off with someone halfway: the crate goes back where it came from.
      hold.moving = null;
      hold.cart = 'pile';
      craft.open = 0;
      continue;
    }
    const round = roundTo(pileOf(here, here.freight), body, cabin);
    craft.open = round.side;
    if (!hold.moving) {
      // Last in, first out.
      const out = hold.crates.findLast((c) => c.to === place);
      const room = hold.crates.length < cabin.slots.length;
      const waiting = room ? depot(world, place).find((c) => c.to !== place) : undefined;
      const next = out ?? waiting;
      if (!next) continue;
      const way = out ? 'out' : 'in';
      hold.moving = { crate: next.id, way, progress: 0, fetch: hold.cart !== (out ? 'door' : 'pile') };
      world.emit('cargo:moving', { craft: e, crate: next.id, way, place });
    }
    const m = hold.moving;
    m.progress += dt / trip(round, m.way, m.fetch).seconds;
    if (m.progress < 1) continue;
    hold.moving = null;
    hold.cart = m.way === 'in' ? 'door' : 'pile';
    const from = m.way === 'in' ? depot(world, place) : hold.crates;
    const into = m.way === 'in' ? hold.crates : depot(world, place);
    const i = from.findIndex((c) => c.id === m.crate);
    if (i < 0) continue;
    const crate = from.splice(i, 1)[0]!;
    crate.at = m.way === 'in' ? { slot: freeSlot(hold.crates) } : freeSpot(world, place);
    into.push(crate);
    craft.load = hold.crates.reduce((n, c) => n + c.mass, 0);
    craft.loadAt = FLOOR;
    if (m.way === 'in') world.emit('cargo:loaded', { craft: e, crate: crate.id, place });
    else world.emit('cargo:unloaded', { craft: e, crate: crate.id, place, condition: crate.condition });
  }
};

const freeSlot = (crates: readonly { at: object }[]): number => {
  const taken = new Set(crates.map((c) => ('slot' in c.at ? c.at.slot : -1)));
  let i = 0;
  while (taken.has(i)) i++;
  return i;
};

const jolt = (world: World, e: Entity, force: number): void => {
  const hold = world.get(e, Hold);
  if (!hold || hold.crates.length === 0 || force <= 0) return;
  let worst = 0;
  for (const c of hold.crates) {
    const by = force * c.fragile;
    c.condition = clamp(c.condition - by, 0, 1);
    worst = Math.max(worst, by);
  }
  if (worst > 0.01) world.emit('cargo:hurt', { craft: e, by: worst });
};

export default defineSim({
  id: 'cargo',
  requires: ['flight', 'places'],
  components: [Hold],
  states: [Depot],
  systems: [{ id: 'cargo.hands', phase: 'react', after: ['flight.readings'], every: 0.05, run: hands }],
  on: {
    'flight:touchdown'({ craft, speed, drift }, world) {
      // A firm landing rattles glass. A hard one breaks it.
      jolt(world, craft, smoothstep(1.7, 6, speed) * 0.9 + smoothstep(4, 12, drift) * 0.4);
    },
    'flight:crash'({ craft }, world) {
      const hold = world.get(craft, Hold);
      if (hold) hold.moving = null;
      jolt(world, craft, 1);
    },
  },
});
