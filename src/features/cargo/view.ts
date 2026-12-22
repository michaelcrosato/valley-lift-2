import { Matrix4, Quaternion, Vector3, type InstancedMesh, type Object3D } from 'three';
import {
  clamp01,
  headingToQuat,
  lerp,
  quat,
  smoothstep,
  vec3,
  wrapAngle,
  type World,
} from '#kernel/index.ts';
import { AIRFRAMES, Craft, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { placeAt, PLACES, type Place } from '#features/places/api.ts';
import { defineView, type Frame } from '#view/feature.ts';
import { peopleFor, type Figure } from '#view/figure.ts';
import { solidsFor, type Built } from '#view/solid.ts';
import { CABINS, Depot, freeSpot, Hold, type Crate, type HoldData } from './api.ts';
import { along, EMPTY_PACE, pileOf, roundTo, step, type Round, type Stop } from './cart.ts';

const KINDS = ['medicine', 'plasma', 'flour', 'blankets', 'pump', 'tools'] as const;
/** Most of one kind drawn at once. */
const MANY = 16;
/** Height of the cart's deck. */
const DECK = 0.8;
/** Beyond this nobody can tell a person from a post. */
const SEEN = 420;

interface Hand {
  readonly figure: Figure;
  /** Which side of the bar is theirs, and where they stand about when there is nothing to push. */
  readonly side: number;
  /** 0 standing about, 1 at the bar. */
  busy: number;
}

/** The cart and the people of one place. */
interface Crew {
  readonly place: Place;
  readonly freight: NonNullable<Place['freight']>;
  readonly pile: Stop;
  readonly cart: Built;
  readonly hands: Hand[];
  round: Round | null;
  /** What the round was worked out for. */
  key: string;
  /** Where the cart is on its round, and how far its wheels have turned. */
  u: number;
  rolled: number;
  readonly was: { x: number; z: number };
}

const p = vec3();
const q = quat();
const m = new Matrix4();
const from = new Vector3();
const to = new Vector3();
const now = new Vector3();
const turnA = new Quaternion();
const turnB = new Quaternion();
const one = new Vector3(1, 1, 1);

export default defineView({
  id: 'cargo',
  order: 62,
  async create({ stage, assets, sim }) {
    const [solids, file, people] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/freight.glb'),
      peopleFor(stage, assets),
    ]);
    const piles = new Map<string, InstancedMesh>();
    for (const kind of KINDS) {
      const mesh = solids.many(file, kind, MANY, { near: true, mid: true });
      mesh.count = 0;
      stage.scene.add(mesh);
      piles.set(kind, mesh);
    }
    const put = (kind: string, at: Vector3, turn: Quaternion): void => {
      const mesh = piles.get(kind) ?? piles.get('tools')!;
      if (mesh.count >= MANY) return;
      mesh.setMatrixAt(mesh.count++, m.compose(at, turn, one));
      mesh.instanceMatrix.needsUpdate = true;
    };

    // The cart comes out of the same file, so take only its own parts.
    const cartFile = { ...file, scene: file.scene.clone() };
    for (const kind of KINDS) cartFile.scene.getObjectByName(kind)?.removeFromParent();

    const crews = new Map<string, Crew>();
    for (const [id, place] of sim.world.content(PLACES)) {
      if (!place.freight) continue;
      const cart = solids.build(cartFile, { reach: { near: true, mid: true } });
      stage.scene.add(cart.root);
      const pile = pileOf(place, place.freight);
      crews.set(id, {
        place,
        freight: place.freight,
        pile,
        cart,
        hands: place.freight.hands.map((name, i) => ({
          figure: people.person(name, [1.03, 0.97][i % 2]),
          side: i % 2 === 0 ? -1 : 1,
          busy: 0,
        })),
        round: null,
        key: '',
        u: 0,
        rolled: 0,
        was: { x: pile.x, z: pile.z },
      });
    }

    const drive = (c: Crew, f: Frame, visit: Visit | undefined): Stop => {
      const { round } = c;
      const moving = visit?.hold.moving;
      if (visit && moving) {
        const key = `${visit.body.p.x.toFixed(1)} ${visit.body.p.z.toFixed(1)}`;
        if (key !== c.key || !round) {
          c.key = key;
          c.round = roundTo(c.pile, visit.body, f.world.define(CABINS, visit.craft.airframe));
        }
        const s = step(c.round!, moving.way, moving.fetch, moving.progress);
        c.u = s.cart;
      } else if (round && c.u % 2 > 0.001) {
        // Nothing more to do: finish the round and leave the cart by the pile.
        const metres = c.u < 1 ? round.there : round.back;
        // Turned back on the way out? Go home the way it came.
        const way = c.u < 1 && c.u < 0.5 ? -1 : 1;
        c.u += (way * EMPTY_PACE * 0.7 * f.dt) / metres;
        if (c.u >= 2 || c.u <= 0) c.u = 0;
      }
      return c.round ? along(c.round, c.u % 2) : c.pile;
    };

    const stand = (c: Crew, f: Frame, at: Stop, visit: Visit | undefined): void => {
      const ground = f.world.use(Ground);
      const y = ground.height(at.x, at.z);
      const { root } = c.cart;
      root.position.set(at.x, y, at.z);
      root.rotation.y = -at.heading;
      const moved = Math.hypot(at.x - c.was.x, at.z - c.was.z);
      if (moved < 3) c.rolled += moved;
      c.was.x = at.x;
      c.was.z = at.z;
      for (const axle of ['axle-front', 'axle-rear']) c.cart.part(axle).rotation.x = -c.rolled / 0.2;

      const rotor = visit ?? nearest(f.world, at);
      const sin = Math.sin(at.heading);
      const cos = Math.cos(at.heading);
      const working = visit?.hold.moving !== undefined && visit.hold.moving !== null;
      const away = c.u % 2 > 0.001;
      const pileSin = Math.sin(c.pile.heading);
      const pileCos = Math.cos(c.pile.heading);
      for (const h of c.hands) {
        // At the bar, behind the cart.
        const bx = at.x + h.side * 0.29 * cos - 1.13 * sin;
        const bz = at.z + h.side * 0.29 * sin + 1.13 * cos;
        // Or behind the crates, out of the way.
        const right = 4.3 + (h.side > 0 ? 0.5 : 0);
        const back = h.side * 0.75 + 0.4;
        const wx = c.pile.x + right * pileCos - back * pileSin;
        const wz = c.pile.z + right * pileSin + back * pileCos;
        const gap = Math.max(1, Math.hypot(bx - wx, bz - wz));
        const want = working || away ? 1 : 0;
        const change = (2.4 * f.dt) / gap;
        const before = h.busy;
        h.busy = want > h.busy ? Math.min(1, h.busy + change * 1.5) : Math.max(0, h.busy - change);
        const s = smoothstep(0, 1, h.busy);
        const x = lerp(wx, bx, s);
        const z = lerp(wz, bz, s);
        const look = rotor ? Math.atan2(rotor.x - x, -(rotor.z - z)) : c.pile.heading - Math.PI / 2;
        let heading = h.busy > 0.92 ? at.heading : look;
        if (h.busy !== before && h.busy <= 0.92)
          heading = h.busy > before ? Math.atan2(bx - wx, -(bz - wz)) : Math.atan2(wx - bx, -(wz - bz));
        const turned = h.figure.heading + wrapAngle(heading - h.figure.heading) * (1 - Math.exp(-9 * f.dt));
        h.figure.to(x, ground.height(x, z), z, turned, f.dt);
        h.figure.doing.push = h.busy > 0.92 ? 1 : 0;
        h.figure.doing.brace = rotor
          ? clamp01(rotor.blow * 1.15) *
            (1 - smoothstep(7, 17, Math.hypot(rotor.x - x, rotor.z - z))) *
            lerp(1, 0.45, s)
          : 0;
        h.figure.doing.folded = h.side > 0 && h.busy < 0.05 ? 1 - h.figure.doing.brace : 0;
        h.figure.doing.hips = h.side < 0 && h.busy < 0.05 ? 1 - h.figure.doing.brace : 0;
        h.figure.look = rotor && h.busy < 0.5 ? rotor : null;
        h.figure.frame(f.dt, f.time);
      }
    };

    /** Draws a crate on its way between the ground, the cart and the cabin. */
    const shift = (c: Crew, f: Frame, crate: Crate, visit: Visit, at: Stop): void => {
      const moving = visit.hold.moving!;
      const s = step(c.round!, moving.way, moving.fetch, moving.progress);
      const deck = now.set(at.x, f.world.use(Ground).height(at.x, at.z) + DECK, at.z);
      turnB.copy(headingToQuat(at.heading));
      const other = (): void => {
        const slot = moving.way === 'in' ? s.leg === 'set' : s.leg === 'fetch' || s.leg === 'lift';
        if (slot) inCabin(f, visit, 'slot' in crate.at ? crate.at.slot : next(visit.hold), to, turnA);
        else if ('x' in crate.at) onGround(c, f.world, crate.at, to, turnA);
        else {
          // Not decided until it is put down: beside the cart, where the next free spot will be.
          const spot = freeSpot(f.world, visit.place);
          onGround(c, f.world, spot, to, turnA);
        }
      };
      other();
      const t =
        s.leg === 'fetch'
          ? 0
          : s.leg === 'lift'
            ? smoothstep(0, 1, s.part)
            : s.leg === 'carry'
              ? 1
              : 1 - smoothstep(0, 1, s.part);
      from.lerpVectors(to, deck, t);
      // Up first and then across, or across and then down.
      const high = Math.max(to.y, deck.y);
      from.y = lerp(from.y, high + 0.05, Math.sin(Math.PI * clamp01(t)) * 0.8);
      turnA.slerp(near(turnB, turnA), t);
      put(crate.kind, from, turnA);
    };

    return {
      frame(f) {
        for (const mesh of piles.values()) mesh.count = 0;
        const visits = new Map<string, Visit>();
        for (const [, craft, hold, body] of f.world.query(Craft, Hold, Body)) {
          const id = placeAt(f.world, body.p.x, body.p.z);
          const v = visitOf(f.world, id ?? '', craft, hold, body);
          if (id !== undefined && craft.read.landed) visits.set(id, v);
          for (const crate of hold.crates) {
            if (crate.id === hold.moving?.crate || !('slot' in crate.at)) continue;
            inCabin(f, v, crate.at.slot, from, turnA);
            put(crate.kind, from, turnA);
          }
        }
        const depots = f.world.state(Depot).at;
        const eye = stage.camera.position;
        for (const [id, c] of crews) {
          const visit = visits.get(id);
          const seen = Math.hypot(eye.x - c.pile.x, eye.z - c.pile.z) < SEEN;
          show(c.cart.root, seen);
          for (const h of c.hands) show(h.figure.root, seen);
          const at = drive(c, f, visit);
          if (!seen) continue;
          stand(c, f, at, visit);
          const moving = visit?.hold.moving;
          for (const crate of depots[id] ?? []) {
            if (crate.id === moving?.crate || !('x' in crate.at)) continue;
            onGround(c, f.world, crate.at, from, turnA);
            put(crate.kind, from, turnA);
          }
          if (!visit || !moving) continue;
          const crate = [...(depots[id] ?? []), ...visit.hold.crates].find((k) => k.id === moving.crate);
          if (crate) shift(c, f, crate, visit, at);
        }
      },
      reset() {
        for (const c of crews.values()) {
          c.round = null;
          c.key = '';
          c.u = 0;
          for (const h of c.hands) h.busy = 0;
        }
      },
    };
  },
});

/** A craft standing at a place. */
interface Visit {
  readonly place: string;
  readonly craft: Readonly<CraftData>;
  readonly hold: Readonly<HoldData>;
  readonly body: Readonly<BodyData>;
  /** Where its rotor is, and how hard it blows. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly blow: number;
}

const visitOf = (world: World, place: string, craft: CraftData, hold: HoldData, body: BodyData): Visit => ({
  place,
  craft,
  hold,
  body,
  x: body.p.x,
  y: body.p.y + world.define(AIRFRAMES, craft.airframe).rotor.hub.y * 0.5,
  z: body.p.z,
  blow: craft.read.blow,
});

/** Any craft near enough to look at. */
const nearest = (world: World, at: Stop): Visit | undefined => {
  for (const [, craft, hold, body] of world.query(Craft, Hold, Body))
    if (Math.hypot(body.p.x - at.x, body.p.z - at.z) < 260) return visitOf(world, '', craft, hold, body);
  return undefined;
};

const show = (o: Object3D, on: boolean): void => {
  if (o.visible !== on) o.visible = on;
};

const near = (b: Quaternion, a: Quaternion): Quaternion => {
  // A crate looks the same turned half round, so never swing it more than a quarter.
  const half = b.clone().multiply(HALF);
  return Math.abs(half.dot(a)) > Math.abs(b.dot(a)) ? half : b;
};
const HALF = new Quaternion(0, 1, 0, 0);

const next = (hold: Readonly<HoldData>): number => {
  let i = 0;
  while (hold.crates.some((c) => 'slot' in c.at && c.at.slot === i)) i++;
  return i;
};

const onGround = (
  c: Crew,
  world: World,
  at: { x: number; z: number; heading: number },
  out: Vector3,
  turn: Quaternion,
): void => {
  out.set(at.x, world.use(Ground).height(at.x, at.z) + c.freight.raise, at.z);
  turn.copy(headingToQuat(at.heading));
};

const inCabin = (f: Frame, v: Visit, slot: number, out: Vector3, turn: Quaternion): void => {
  between(v.body, f.alpha, p, q);
  const { slots } = f.world.define(CABINS, v.craft.airframe);
  out.copy(slots[Math.min(slot, slots.length - 1)]!);
  turn.copy(q);
  out.applyQuaternion(turn).add(p);
};
