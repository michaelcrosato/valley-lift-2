import {
  add3,
  defineSim,
  len3,
  rotate3,
  set3,
  unrotate3,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { lineOf, PIN_HEIGHT, WIRES, type Line, type Pole } from '#world/line.ts';
import { AIRFRAMES, Craft, hurt, type Airframe, type CraftData } from '#features/flight/api.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import { Body, push, speedAt, type BodyData } from '#features/physics/api.ts';
import { OVERHEAD, PLACES } from '#features/places/api.ts';
import {
  isSeen,
  look,
  nameOf,
  raisedOf,
  STRANDS,
  stretches,
  Telegraph,
  Wires,
  wiresOf,
  type Strand,
  type Wired,
} from './api.ts';

/**
 * How hard one wire pulls before it breaks, N, how quickly it gets there, N/m, and how far it can be pulled, m. Together
 * about ten kilojoules: two of them stop an empty Heron at a fast walk, and all four only slow it down at speed.
 */
const PULL = 6500;
const STIFF = 7000;
const SNAPS = 2;
/** Share of its speed a rotor loses to each wire it cuts. */
const BITE = 0.035;

/** Numbers per span for finding those nearby: middle x, y, z and half the length. */
const mids = new WeakMap<Line, Float32Array>();
const midsOf = (line: Line): Float32Array => {
  let m = mids.get(line);
  if (!m) {
    m = new Float32Array(line.spans.length * 4);
    for (const [i, s] of line.spans.entries()) {
      const a = line.poles[s.from]!;
      const b = line.poles[s.to]!;
      m.set(
        [
          (a.x + b.x) / 2,
          (a.y + b.y) / 2 + PIN_HEIGHT,
          (a.z + b.z) / 2,
          Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 2,
        ],
        i * 4,
      );
    }
    mids.set(line, m);
  }
  return m;
};

type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];
const hulls = new WeakMap<Airframe, readonly Box[]>();
/** What a wire can get hold of: everything from the skids to the mast, and the tail. */
const hullOf = (a: Airframe): readonly Box[] => {
  let h = hulls.get(a);
  if (!h) {
    const feet = a.skids.points;
    const x = Math.max(...feet.map((p) => p.x)) + 0.1;
    const low = Math.min(...feet.map((p) => p.y));
    const nose = Math.min(...feet.map((p) => p.z)) - 1.6;
    const back = Math.max(...feet.map((p) => p.z)) + 0.6;
    h = [
      [-x, x, low, a.rotor.hub.y - 0.15, nose, back],
      [-0.3, 0.3, -0.2, a.tail.at.y + 1, back, a.tail.at.z + 0.9],
    ];
    hulls.set(a, h);
  }
  return h;
};

/** The middle of the stretch of a line that is inside a box, as metres along it. */
const inside = (p: Vec3, d: Vec3, b: Box, from: number, to: number): number | undefined => {
  let t0 = from;
  let t1 = to;
  for (const [at, way, lo, hi] of [
    [p.x, d.x, b[0], b[1]],
    [p.y, d.y, b[2], b[3]],
    [p.z, d.z, b[4], b[5]],
  ] as const) {
    if (Math.abs(way) < 1e-6) {
      if (at < lo || at > hi) return undefined;
      continue;
    }
    const a = (lo - at) / way;
    const c = (hi - at) / way;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  return t0 < t1 ? (t0 + t1) / 2 : undefined;
};

/** Where a line meets a flat round disc a hand thick, as metres along it. */
const throughDisc = (
  p: Vec3,
  d: Vec3,
  hub: Vec3,
  r: number,
  from: number,
  to: number,
): number | undefined => {
  const x = p.x - hub.x;
  const y = p.y - hub.y;
  const z = p.z - hub.z;
  const flat = d.x * d.x + d.z * d.z;
  if (flat < 1e-6) return undefined;
  const mid = -(x * d.x + z * d.z) / flat;
  const off2 = (x + d.x * mid) ** 2 + (z + d.z * mid) ** 2;
  if (off2 > r * r) return undefined;
  const half = Math.sqrt((r * r - off2) / flat);
  const a = Math.max(from, mid - half);
  const b = Math.min(to, mid + half);
  if (a >= b) return undefined;
  const ya = y + d.y * a;
  const yb = y + d.y * b;
  if (ya * yb <= 0) return a + ((b - a) * ya) / (ya - yb || 1);
  return Math.min(Math.abs(ya), Math.abs(yb)) < 0.12 ? (a + b) / 2 : undefined;
};

const rel = vec3();
const dir = vec3();
const spot = vec3();
const speed = vec3();
const force = vec3();

/** Every wire that is up, near a spot or not. */
const find = (world: World, id: string): Strand | undefined => {
  const { line, up } = world.use(Telegraph);
  for (const [i, wires] of wiresOf(line).entries())
    for (const w of wires) if (w.id === id) return up[i]! & (1 << w.wire) ? w : undefined;
  for (const strands of world.content(STRANDS).values())
    for (const s of strands(world)) if (s.id === id) return s;
  return undefined;
};

const cut = (
  world: World,
  e: Entity,
  w: Strand | Wired,
  at: Vec3,
  by: 'body' | 'rotor',
  fast: number,
): void => {
  const t = world.use(Telegraph);
  const s = world.state(Wires);
  // All the others are up because somebody wants to talk.
  let live = true;
  if ('span' in w) {
    const bit = 1 << w.wire;
    live = (t.live[w.span]! & bit) !== 0;
    const name = nameOf(t.line, w.span);
    s.cut[name] = (s.cut[name] ?? 0) | bit;
    look(world, w.span);
  }
  const rope = 'rope' in w && w.rope === true;
  if (!rope) s.count++;
  world.emit('telegraph:cut', {
    ...{ craft: e, id: w.id, live, rope, x: at.x, y: at.y, z: at.z },
    ...{ by, speed: fast, count: s.count },
  });
  // Blades cut a wire like that and are hardly ever the same again. On the nose or the skids it depends on the speed.
  hurt(world, e, by === 'rotor' ? 0.2 : 0.035 + 0.0042 * fast, 'wire');
};

/** What happens where a wire and a helicopter meet, if they do. */
const touch = (world: World, e: Entity, c: CraftData, b: BodyData, w: Strand | Wired): void => {
  const a = world.define(AIRFRAMES, c.airframe);
  const { from: p, to: q, sag } = w;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const dz = q.z - p.z;
  const flat = dx * dx + dz * dz;
  const f = Math.min(1, Math.max(0, ((b.p.x - p.x) * dx + (b.p.z - p.z) * dz) / flat));
  // This close to it, a wire is as good as straight.
  set3(rel, p.x + dx * f, p.y + dy * f - 4 * sag * f * (1 - f), p.z + dz * f);
  set3(dir, dx, dy - 4 * sag * (1 - 2 * f), dz);
  const long = len3(dir);
  set3(dir, dir.x / long, dir.y / long, dir.z / long);
  set3(rel, rel.x - b.p.x, rel.y - b.p.y, rel.z - b.p.z);
  unrotate3(rel, b.q, rel);
  unrotate3(dir, b.q, dir);
  const from = -f * long;
  const to = (1 - f) * long;
  const spins = c.rotor.speed > a.rotor.speed * 0.25;
  const blade = spins ? throughDisc(rel, dir, a.rotor.hub, a.rotor.radius, from, to) : undefined;
  let hit = blade;
  if (hit === undefined) for (const h of hullOf(a)) hit ??= inside(rel, dir, h, from, to);
  if (hit === undefined) return;
  const on = vec3(rel.x + dir.x * hit, rel.y + dir.y * hit, rel.z + dir.z * hit);
  add3(spot, rotate3(spot, b.q, on), b.p);
  speedAt(speed, b, spot);
  if (blade !== undefined) {
    c.rotor.speed *= 1 - BITE;
    cut(world, e, w, spot, 'rotor', len3(speed));
    return;
  }
  // Only what goes across the wire pulls at it.
  rotate3(dir, b.q, dir);
  const along = speed.x * dir.x + speed.y * dir.y + speed.z * dir.z;
  set3(speed, speed.x - along * dir.x, speed.y - along * dir.y, speed.z - along * dir.z);
  const fast = len3(speed);
  if (fast < 0.05) return;
  const at = { ...spot };
  const way = vec3(speed.x / fast, speed.y / fast, speed.z / fast);
  world.state(Wires).caught.push({ craft: e, id: w.id, at, way, on, speed: fast });
  world.emit('telegraph:caught', { craft: e, id: w.id, x: at.x, y: at.y, z: at.z });
};

/** Wires pull, and then they break. */
const strain = (world: World): void => {
  const t = world.use(Telegraph);
  const { line, up } = t;
  const wires = wiresOf(line);
  const state = world.state(Wires);
  const m = midsOf(line);
  for (const [e, c, b] of world.query(Craft, Body)) {
    if (c.wrecked) {
      if (state.caught.length > 0) state.caught = state.caught.filter((w) => w.craft !== e);
      continue;
    }
    // ---- those that have it already
    if (state.caught.length > 0) {
      const broken: typeof state.caught = [];
      state.caught = state.caught.filter((w) => {
        if (w.craft !== e) return true;
        add3(spot, rotate3(spot, b.q, w.on), b.p);
        const far = (spot.x - w.at.x) * w.way.x + (spot.y - w.at.y) * w.way.y + (spot.z - w.at.z) * w.way.z;
        if (far < -0.04) {
          world.emit('telegraph:slipped', { craft: e, id: w.id });
          return false;
        }
        if (far > SNAPS) {
          broken.push(w);
          return false;
        }
        const f = -Math.min(PULL, STIFF * Math.max(0, far));
        push(b, set3(force, w.way.x * f, w.way.y * f, w.way.z * f), spot);
        return true;
      });
      for (const w of broken) {
        add3(spot, rotate3(spot, b.q, w.on), b.p);
        const wire = find(world, w.id);
        if (wire) cut(world, e, wire, spot, 'body', w.speed);
      }
    }

    // ---- those it is just running into
    const has = (id: string): boolean => state.caught.some((w) => w.id === id);
    for (let i = 0; i < up.length; i++) {
      if (!up[i]) continue;
      const o = i * 4;
      const reach = m[o + 3]! + 11;
      if (
        Math.abs(m[o]! - b.p.x) > reach ||
        Math.abs(m[o + 2]! - b.p.z) > reach ||
        Math.abs(m[o + 1]! - b.p.y) > reach * 0.6 + 6
      )
        continue;
      for (let k = 0; k < WIRES; k++) {
        const w = wires[i]![k]!;
        if (up[i]! & (1 << k) && !has(w.id)) touch(world, e, c, b, w);
      }
    }
    for (const strands of world.content(STRANDS).values())
      for (const w of strands(world)) if (close(w, b.p) && !has(w.id)) touch(world, e, c, b, w);
  }
};

/** Whether a wire could be within reach of a helicopter there. */
const close = ({ from, to }: Strand, p: Vec3): boolean => {
  const reach = Math.hypot(to.x - from.x, to.z - from.z) / 2 + 11;
  return (
    Math.abs((from.x + to.x) / 2 - p.x) < reach &&
    Math.abs((from.z + to.z) / 2 - p.z) < reach &&
    Math.abs((from.y + to.y) / 2 - p.y) < reach * 0.6 + 6
  );
};

/** Things are solid this close to whatever moves. */
const REACH = 24;
const poleShape =
  (p: Pole, broken: boolean): Standing['shapes'] =>
  (r) => {
    const tall = broken ? 1.8 : 7.4;
    // Leaning a little: turned about the axis across the way it leans.
    const lean = Math.hypot(p.leanX, p.leanZ);
    const half = Math.atan(lean) / 2;
    const s = lean > 0 ? Math.sin(half) / lean : 0;
    return [
      r.ColliderDesc.cylinder(tall / 2, 0.13)
        .setTranslation(p.x + (p.leanX * tall) / 2, p.y + tall / 2, p.z + (p.leanZ * tall) / 2)
        .setRotation({ x: p.leanZ * s, y: 0, z: -p.leanX * s, w: Math.cos(half) })
        .setFriction(0.6),
      ...(broken
        ? []
        : [
            r.ColliderDesc.cuboid(0.96, 0.06, 0.05)
              .setTranslation(p.x + p.leanX * 6.8, p.y + 6.8, p.z + p.leanZ * 6.8)
              .setRotation({ x: 0, y: Math.sin(p.turn / 2), z: 0, w: Math.cos(p.turn / 2) }),
          ]),
    ];
  };

/** The telegraph beside the road. It is dead, but its wires are hard to see and do a helicopter no good. */
export default defineSim({
  id: 'telegraph',
  requires: ['ground', 'places', 'flight'],
  states: [Wires],
  setup(world) {
    const { terrain } = world.use(Ground);
    const line = lineOf(
      terrain,
      [...world.content(PLACES).values()].map((p) => p.site),
    );
    const none = (all: { readonly length: number }): Uint8Array => new Uint8Array(all.length);
    world.provide(Telegraph, {
      line,
      up: Uint8Array.from(line.spans, (s) => s.up),
      live: none(line.spans),
      raised: new Float32Array(line.poles.length),
      seen: none(line.poles),
      changes: 0,
    });
  },
  resume(world) {
    const { line, raised, seen } = world.use(Telegraph);
    const s = world.state(Wires);
    for (const i of line.spans.keys()) look(world, i);
    for (const [i, p] of line.poles.entries()) {
      raised[i] = raisedOf(s, p);
      seen[i] = isSeen(s, p) ? 1 : 0;
    }
  },
  systems: [{ id: 'telegraph.strain', phase: 'push', run: strain }],
  content: [
    OVERHEAD.entry('telegraph', stretches),
    STANDING.entry('telegraph', (world, x, z) => {
      const near: Standing[] = [];
      const { line, raised } = world.use(Telegraph);
      for (const [i, p] of line.poles.entries()) {
        if ((p.x - x) ** 2 + (p.z - z) ** 2 >= REACH * REACH) continue;
        const broken = p.broken && raised[i]! < 1;
        near.push({
          key: `pole ${i}${broken ? ' broken' : ''}`,
          kind: 'building',
          shapes: poleShape(p, broken),
        });
      }
      return near;
    }),
  ],
});
