import { Color, Matrix4, Quaternion, Vector3, type Group } from 'three';
import { clamp01, headingToQuat, lerp, quat, vec3, type World } from '#kernel/index.ts';
import { isDark } from '#features/clock/api.ts';
import { AIRFRAMES, Craft, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { PLACES, standAt, type Place } from '#features/places/api.ts';
import { Copies } from '#view/copies.ts';
import { defineView, type Frame } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import { solidsFor, type Built } from '#view/solid.ts';
import { BRITTLE, cartAt, Depot, freeSlot, freeSpot, Hold, OPEN, type CartData, type Crate } from './api.ts';
import { remains } from './brittle.ts';
import { along, type Stop } from './cart.ts';
import { across, byPile, lifted, slid } from './lift.ts';
import { Dust } from './view/dust.ts';

/** What is in the freight model and is not freight. */
const CART = 'cart';
const LANTERN = 'lantern';
/** And what one sees in something that is open: white, as if it lay at 0. */
const LIQUID = 'paint';
const TOOLS: readonly string[] = [
  CART,
  LANTERN,
  'hammer',
  'pliers',
  'ladder',
  'bundle',
  'board',
  'table-top',
  'table',
  'bowl',
  'little-spoon',
  'peel',
  'pole',
  'lighter',
  'netting',
  'tablecloth',
  'handset',
  'wares',
  'sack',
  'loaf',
  'loaf-cut',
  'splat',
  'brush',
  'paint-pot',
  'pane',
  'pane-broken',
];
/** Where the lantern hangs on the cart after dark: at its front, out of the way of what is on it. */
const HOOK = [0.34, 0.75, -0.72] as const;
/** Most of one kind drawn at once. */
const MANY = 16;
/** Height of the cart's deck. */
const DECK = 0.8;
/** Radius of its wheels. */
const WHEEL = 0.2;
/** Beyond this nobody can tell a crate from a stone. */
const SEEN = 420;

/** What one place has standing about. */
interface Yard {
  readonly place: Place;
  readonly raise: number;
  readonly pile: Stop;
  readonly model: Built;
  readonly lantern: Group;
  /** How far its wheels have turned, and where it was. */
  rolled: number;
  was: { readonly x: number; readonly z: number };
}

/** Somewhere a crate can be. */
interface Berth {
  readonly at: Vector3;
  readonly turn: Quaternion;
}

const p = vec3();
const q = quat();
const m = new Matrix4();
const lies = new Matrix4();
const one = new Vector3(1, 1, 1);
const tint = new Color();
const inside = new Matrix4();
const berth = (): Berth => ({ at: new Vector3(), turn: new Quaternion() });
const rest = berth();
const deck = berth();
const half = new Quaternion();
/** How much redder, greener and bluer a copy is. */
const own = [0, 0, 0];
const HALF = new Quaternion(0, 1, 0, 0);

export default defineView({
  id: 'cargo',
  order: 62,
  async create(ctx) {
    const { stage, assets, sim } = ctx;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/freight.glb')]);
    const reach = { near: true, mid: true };
    const piles = new Map<string, Copies>();
    const pile = (name: string, most: number): void => {
      piles.set(name, new Copies(stage, solids, file, name, most, reach));
    };
    for (const { name: kind } of file.scene.children) if (!TOOLS.includes(kind)) pile(kind, MANY);
    // What stands in some of them one can count.
    const full = new Map<string, { readonly holds: number; readonly at: readonly Matrix4[] }>();
    for (const [kind, { holds, pieces }] of sim.world.content(BRITTLE)) {
      if (!pieces) continue;
      for (const name of [pieces.whole, pieces.broken]) pile(name, MANY * holds);
      full.set(kind, {
        holds,
        at: pieces.at.map(({ x, y, z, turn }) => new Matrix4().makeRotationY(turn).setPosition(x, y, z)),
      });
    }
    const draw = (name: string, at: Matrix4): void => {
      const copies = piles.get(name);
      if (!copies) throw new Error(`There is no "${name}" in freight.glb`);
      copies.add(at);
    };
    /** Every piece that is still in there, whole or not. */
    const count = (world: World, crate: Crate): void => {
      const has = full.get(crate.kind);
      const pieces = world.content(BRITTLE).get(crate.kind)?.pieces;
      if (!has || !pieces) return;
      for (const [i, how] of remains(crate, has.holds).entries())
        if (how !== 'gone') draw(pieces[how], inside.multiplyMatrices(m, has.at[i]!));
    };
    const put = (world: World, crate: Crate, b: Berth): void => {
      draw(crate.look ?? crate.kind, m.compose(b.at, b.turn, one));
      count(world, crate);
      const of = world.content(OPEN).get(crate.kind);
      if (!of?.bare || crate.condition < 0.01) return;
      // What is in there leans without getting any wider: every point of it goes up or down, and only it looks elsewhere.
      const { x, z } = ('slot' in crate.at && crate.wave) || { x: 0, z: 0 };
      const n = Math.hypot(x, 1, z);
      const high = of.bare.bottom + crate.condition * of.deep;
      m.multiply(lies.set(1, -x / n, 0, 0, x, 1 / n, z, high, 0, -z / n, 1, 0, 0, 0, 0, 1));
      tint.set(of.bare.colour).toArray(own);
      own.forEach((c, i) => (m.elements[i * 4 + 3] = c - 1));
      draw(LIQUID, m);
    };

    const yards = new Map<string, Yard>();
    for (const [id, place] of sim.world.content(PLACES)) {
      if (!place.freight) continue;
      const model = solids.build(file, { reach: { near: true, mid: true }, only: [CART] });
      const lantern = solids.build(file, { reach: { near: true }, only: [LANTERN] }).root;
      lantern.position.set(...HOOK);
      model.root.add(lantern);
      stage.scene.add(model.root);
      const pile = standAt(place, place.freight);
      yards.set(id, { place, raise: place.freight.raise, pile, model, lantern, rolled: 0, was: pile });
    }

    /** Draws a crate that is on the cart, or being shifted between the cart and where it stands. */
    const shift = (y: Yard, f: Frame, id: string, cart: CartData, crate: Crate, at: Stop): void => {
      const { world } = f;
      deck.at.set(at.x, world.use(Ground).height(at.x, at.z) + DECK, at.z);
      deck.turn.copy(headingToQuat(at.heading));
      // Up onto the cart, along on it, or down from it.
      const on = cart.crate ? 1 - across(cart.shift) : across(cart.shift);
      const { task } = cart;
      const craft = task && world.get(task.craft, Craft);
      const body = task && world.get(task.craft, Body);
      if (task && craft && body && (task.way === 'in') === (cart.crate !== null)) {
        const slot = 'slot' in crate.at ? crate.at.slot : freeSlot(world.need(task.craft, Hold).crates);
        inCabin(f, craft, body, slot, rest);
      } else {
        const spot = 'x' in crate.at ? crate.at : freeSpot(world, id);
        onGround(y, world, spot, rest);
        const lift = byPile(at, spot, on);
        if (lift) {
          // In somebody's arms.
          rest.at.set(lift.crate.x, lifted(rest.at.y, deck.at.y, on), lift.crate.z);
          rest.turn.copy(headingToQuat(lift.crate.heading));
          put(world, crate, rest);
          return;
        }
      }
      // Up first and then across, or across and then down.
      const high = Math.max(rest.at.y, deck.at.y) + 0.05;
      // A crate looks the same turned half round, so never swing it more than a quarter.
      half.copy(deck.turn).multiply(HALF);
      if (Math.abs(half.dot(rest.turn)) > Math.abs(deck.turn.dot(rest.turn))) deck.turn.copy(half);
      const far = cart.crate ? slid(on) : on;
      rest.at.lerp(deck.at, far);
      rest.at.y = lerp(rest.at.y, high, Math.sin(Math.PI * clamp01(far)) * 0.8);
      rest.turn.slerp(deck.turn, far);
      put(world, crate, rest);
    };

    const dust = new Dust(stage, puffsFor(stage));

    return {
      reset() {
        dust.clear();
      },
      event(e) {
        if (e.type === 'cargo:hurt') dust.burst(ctx.sim.world, e.data.craft, e.data.by);
      },
      frame(f) {
        const { world, alpha } = f;
        dust.frame(world, f.dt);
        const ground = world.use(Ground);
        for (const copies of piles.values()) copies.begin();
        const eye = stage.camera.position;

        // What is being shifted right now is drawn by the cart it goes to.
        const moving = new Set<number>();
        for (const [id, y] of yards) {
          const seen = Math.hypot(eye.x - y.pile.x, eye.z - y.pile.z) < SEEN;
          const { root } = y.model;
          if (root.visible !== seen) root.visible = seen;
          if (!seen) continue;
          const cart = cartAt(world, id);
          y.lantern.visible = cart.crew.length > 0 && isDark(world);
          const at = cart.round ? along(cart.round, lerp(cart.u0, cart.u, alpha)) : y.pile;
          root.position.set(at.x, ground.height(at.x, at.z), at.z);
          root.rotation.y = -at.heading;
          const far = Math.hypot(at.x - y.was.x, at.z - y.was.z);
          const ahead = (at.x - y.was.x) * Math.sin(at.heading) - (at.z - y.was.z) * Math.cos(at.heading);
          if (far < 3) y.rolled += Math.sign(ahead) * far;
          y.was = { x: at.x, z: at.z };
          for (const axle of ['axle-front', 'axle-rear']) y.model.part(axle).rotation.x = -y.rolled / WHEEL;

          const depot = world.state(Depot).at[id] ?? [];
          const { task } = cart;
          const from =
            cart.crate ??
            (cart.shift > 0 && task
              ? [...depot, ...(world.get(task.craft, Hold)?.crates ?? [])].find((c) => c.id === task.crate)
              : undefined);
          if (from) {
            moving.add(from.id);
            shift(y, f, id, cart, from, at);
          }
          for (const crate of depot) {
            if (moving.has(crate.id) || !('x' in crate.at)) continue;
            onGround(y, world, crate.at, rest);
            put(world, crate, rest);
          }
        }
        for (const [, craft, hold, body] of world.query(Craft, Hold, Body))
          for (const crate of hold.crates) {
            if (moving.has(crate.id) || !('slot' in crate.at)) continue;
            inCabin(f, craft, body, crate.at.slot, rest);
            put(world, crate, rest);
          }
        for (const copies of piles.values()) copies.end();
      },
    };
  },
});

const onGround = (y: Yard, world: World, at: Stop, out: Berth): void => {
  out.at.set(at.x, world.use(Ground).height(at.x, at.z) + y.raise, at.z);
  out.turn.copy(headingToQuat(at.heading));
};

const inCabin = (
  f: Frame,
  craft: Readonly<CraftData>,
  body: Readonly<BodyData>,
  slot: number,
  out: Berth,
): void => {
  between(body, f.alpha, p, q);
  const { slots = [] } = f.world.define(AIRFRAMES, craft.airframe).cabin ?? {};
  out.at.copy(slots[Math.min(slot, slots.length - 1)] ?? p);
  out.turn.copy(q);
  out.at.applyQuaternion(out.turn).add(p);
};
