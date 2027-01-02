import { DynamicDrawUsage, Matrix4, Quaternion, Vector2, Vector3 } from 'three';
import {
  add3,
  clamp01,
  damp,
  dampAngle,
  hash2,
  hashString,
  lerp,
  quat,
  rotate3,
  smoothstep,
  TAU,
  vec3,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { WIRES, type Pole } from '#world/line.ts';
import { Body, between } from '#features/physics/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import { shapeRange, solidsFor } from '#view/solid.ts';
import { WireMesh } from '#view/wires.ts';
import { nameOf, STRANDS, Telegraph, tiltOf, Wires, wiresOf, type Strand } from './api.ts';

/** Metres at which a pole turns into its simpler shapes, and where it is too thin to draw. For high quality. */
const EDGES = [0, 48, 170, 1500] as const;
const LEVELS = ['near', 'mid', 'far'] as const;
/** What a pole is drawn with. One that has been mended is what is left of it, a young spruce, and what ties them together. */
const KINDS = ['pole', 'pole-broken', 'stump', 'spruce', 'ropes'] as const;
type Kind = (typeof KINDS)[number];
const kindsOf = (p: Pole, raised: number): readonly Kind[] => {
  if (!p.broken) return ['pole'];
  if (raised === 0) return ['pole-broken'];
  return raised < 1 ? ['stump', 'spruce'] : ['stump', 'spruce', 'ropes'];
};
/** Wires are drawn this far off. */
const WIRE_REACH = 850;
/** Metres the eye can go before the lists are made again. */
const SLACK = 5;
/** Seconds a cut wire takes to come to rest. */
const FALL = 1.7;
/** Seconds in which somebody pulls a wire up from the ground. */
const RISES = 4.5;
/** How bright new copper is. Less than nothing says that it is new. */
const NEW = -0.9;
/** The strip of cloth on a pole that somebody has seen to: how high up, and from where to where it is drawn. */
const STRIP = { high: 6.2, off: 0.12, near: 60, far: 460 } as const;

/** What hangs from an insulator after a wire has come down: to the ground, and then along it. */
interface Hanging {
  readonly pin: Vec3;
  readonly bend: Vec3;
  readonly down: Vec3;
  readonly curl: Vec3;
  readonly end: Vec3;
}

export default defineView({
  id: 'telegraph',
  order: 46,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/telegraph.glb'),
    ]);
    const { line } = ctx.sim.world.use(Telegraph);
    const land = (x: number, z: number): number => stage.land.terrain.height(x, z);
    const strung = wiresOf(line);
    const { treeNear, treeMid } = stage.quality;
    const closer = [0, treeNear / 80, treeMid / 260, Math.min(1.3, 0.5 + (0.5 * treeMid) / 260)];
    const edges = EDGES.map((e, i) => e * closer[i]!);
    const broken = line.poles.filter((p) => p.broken).length;

    const shelves = LEVELS.flatMap((l, i) => {
      const from = edges[i]!;
      const to = edges[i + 1]!;
      if (to <= from) return [];
      const range = shapeRange(from, to, i === 2 ? 0.75 : 0.93);
      return KINDS.flatMap((kind) => {
        // From afar nobody can see how it is tied.
        if (kind === 'ropes' && l === 'far') return [];
        const most = kind === 'pole' ? line.poles.length - broken : broken;
        const mesh = solids.many(file, `${kind}-${l}`, Math.max(1, most), { range });
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.count = 0;
        mesh.visible = false;
        stage.scene.add(mesh);
        return { kind, mesh, from: Math.max(0, from * 0.86 - SLACK), to: to + SLACK };
      });
    });

    /** `share` is how far a pole is up, from 0 to 1. It goes up along the line. */
    const place = (m: Float32Array, i: number, p: Pole, share: number): void => {
      const c = Math.cos(p.turn);
      const s = Math.sin(p.turn);
      const over = share < 1 ? tiltOf(p, share, land) : 0;
      const [x, y, z] = [
        p.leanX * share + s * Math.sin(over),
        (1 - p.leanX ** 2 - p.leanZ ** 2) ** (share / 2) * Math.cos(over),
        p.leanZ * share + c * Math.sin(over),
      ];
      const long = Math.hypot(x, y, z);
      // Its arm stays level, whichever way it leans.
      const level = (c * x - s * z) / long;
      const wide = Math.sqrt(1 - level * level);
      const [ux, uy, uz] = [x / long, y / long, z / long];
      const [ax, ay, az] = [(c - level * ux) / wide, (-level * uy) / wide, (-s - level * uz) / wide];
      const light = 0.22 * (p.luck - 0.5);
      m.set(
        [
          ...[ax, ay, az, light],
          ...[ux, uy, uz, light],
          ...[ay * uz - az * uy, az * ux - ax * uz, ax * uy - ay * ux, light * 0.8],
          ...[p.x, p.y - 0.02, p.z, 1],
        ],
        i,
      );
    };

    // ---- the strips
    const waves = { value: new Vector2(0, 0.5) };
    const strips = (
      [
        ['strip-near', 0, STRIP.near],
        ['strip-far', STRIP.near, STRIP.far],
      ] as const
    ).map(([name, from, to]) => {
      const range = shapeRange(from, to);
      const mesh = solids.many(file, name, line.poles.length, { range, uniforms: { uFlag: waves } });
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.count = 0;
      stage.scene.add(mesh);
      return { mesh, from: from * 0.86, to };
    });
    /** Which way each of them flies, a compass heading. */
    const flies = new Float32Array(line.poles.length);
    const gust = { x: 0, z: 0 };
    const own = new Matrix4();
    const turn = new Quaternion();
    const at = new Vector3();
    const wave = (world: World, dt: number, seen: Uint8Array, eye: Vector3): void => {
      for (const s of strips) s.mesh.count = 0;
      let blows = 0;
      let least = Infinity;
      for (const [i, p] of line.poles.entries()) {
        if (!seen[i]) continue;
        const up = Math.sqrt(1 - p.leanX ** 2 - p.leanZ ** 2);
        at.set(p.x + p.leanX * STRIP.high, p.y + up * STRIP.high, p.z + p.leanZ * STRIP.high);
        const far = at.distanceTo(eye);
        if (far > STRIP.far) continue;
        windAt(a, world, at);
        stage.wash(gust, at.x, at.y, at.z);
        const [x, z] = [a.x + gust.x, a.z + gust.z];
        if (far < least) {
          least = far;
          blows = Math.hypot(x, z);
        }
        const way = (flies[i] = dampAngle(flies[i]!, Math.atan2(x, -z), 2.4, dt));
        at.x += Math.sin(way) * STRIP.off;
        at.z -= Math.cos(way) * STRIP.off;
        own.compose(at, turn.setFromAxisAngle(UP, -way), ONE);
        for (const s of strips) if (far >= s.from && far <= s.to) s.mesh.setMatrixAt(s.mesh.count++, own);
      }
      for (const { mesh } of strips) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = mesh.visible;
      }
      const live = damp(waves.value.y, smoothstep(0.8, 6, blows), 1.6, dt);
      waves.value.set((waves.value.x + dt * (3 + 2.2 * blows)) % (10 * TAU), live);
    };

    const wires = new WireMesh(stage, line.spans.length * WIRES + 900);
    /** Wires that have just been cut, by id: where, and how many seconds ago. */
    const falling = new Map<string, { readonly at: Vec3; age: number }>();
    /** Those that are just going up, and from which of their two poles somebody pulls. */
    const pulled = new Map<string, { readonly second: boolean; age: number }>();
    /** Wires of somebody else's, those that are up, and those that have come down since the game was loaded. */
    let others = new Map<string, Strand>();
    const loose = new Map<string, Strand>();
    const drawnFrom = new Vector3(Infinity, 0, 0);
    let seenAt = -1;
    let moving = false;
    /** Hours have just gone by at once. Whatever has been done meanwhile is not to be seen going on. */
    let slept = false;

    const hung = new Map<string, Hanging>();
    /** How a wire lies that has come down, from one of its two ends. It never changes, so it is worked out once. */
    const hanging = (ground: GroundService, w: Strand, seed: number, second: boolean): Hanging => {
      const key = `${w.id} ${second ? 1 : 0}`;
      let h = hung.get(key);
      if (h) return h;
      const pin = second ? w.to : w.from;
      const other = second ? w.from : w.to;
      const down = (x: number, z: number): Vec3 => vec3(x, ground.height(x, z, pin.y) + 0.05, z);
      const long = Math.hypot(other.x - pin.x, other.z - pin.z) || 1;
      const dx = (other.x - pin.x) / long;
      const dz = (other.z - pin.z) / long;
      const luck = (n: number): number => hash2(seed + (second ? 1 : 0), n, 661);
      const out = Math.min(long * 0.3, 0.7 + 2.3 * luck(1) ** 1.5);
      const aside = (luck(2) - 0.5) * 1.6;
      const x = pin.x + dx * out - dz * aside;
      const z = pin.z + dz * out + dx * aside;
      const rest = Math.min(long * 0.45, 3 + 9 * luck(3));
      const veer = (luck(4) - 0.5) * 1.9;
      const ex = x + (dx * Math.cos(veer) - dz * Math.sin(veer)) * rest;
      const ez = z + (dz * Math.cos(veer) + dx * Math.sin(veer)) * rest;
      const bow = (luck(5) - 0.5) * rest * 0.8;
      const on = down(x, z);
      h = {
        pin,
        bend: vec3(
          pin.x + (x - pin.x) * 0.12,
          on.y + (pin.y - on.y) * (0.1 + 0.18 * luck(6)),
          pin.z + (z - pin.z) * 0.12,
        ),
        down: on,
        curl: down(x + dx * rest * 0.55 - dz * bow, z + dz * rest * 0.55 + dx * bow),
        end: down(ex, ez),
      };
      hung.set(key, h);
      return h;
    };

    const p = vec3();
    const q = quat();
    const a = vec3();
    const b = vec3();
    const c = vec3();
    const d = vec3();
    const mid = (out: Vec3, u: Vec3, v: Vec3, drop: number): Vec3 => {
      out.x = (u.x + v.x) / 2;
      out.y = (u.y + v.y) / 2 - drop;
      out.z = (u.z + v.z) / 2;
      return out;
    };

    /** One end of a wire that has just been cut, on its way down. */
    const drop = (h: Hanging, at: Vec3, age: number, luck: number): void => {
      // It springs back at once. Down it goes no faster than anything else.
      const back = 1 - Math.exp(-age * 5.5);
      const fell = 4.9 * age * age;
      const whip = Math.sin(age * 17 + luck * 6) * Math.exp(-age * 2.6) * 1.1;
      const go = (out: Vec3, share: number, to: Vec3): Vec3 => {
        const x = h.pin.x + (at.x - h.pin.x) * share;
        const y = h.pin.y + (at.y - h.pin.y) * share;
        const z = h.pin.z + (at.z - h.pin.z) * share;
        out.x = x + (to.x - x) * back + whip * share * 0.7;
        out.z = z + (to.z - z) * back - whip * share * 0.5;
        out.y = Math.max(to.y, y - fell * (0.4 + 0.6 * share) + Math.abs(whip) * share * 0.6);
        return out;
      };
      const u = go(a, 0.25, h.bend);
      const v = go(b, 0.5, h.down);
      const w = go(c, 0.75, h.curl);
      const e = go(d, 1, h.end);
      wires.add(h.pin, u, v, 0.1, luck, 1.3);
      wires.add(v, w, e, 0.1, luck, 1.3);
    };

    /** A wire that is up, or on its way there, or that something has run into. */
    const stretch = (world: World, w: Strand, luck: number, bright: number, alpha: number): void => {
      const { from, to } = w;
      const held = world.state(Wires).caught.find((c) => c.id === w.id);
      const body = held && world.get(held.craft, Body);
      if (body) {
        // Pulled tight round whatever has run into it.
        between(body, alpha, p, q);
        add3(d, rotate3(d, q, held.on), p);
        wires.add(from, mid(a, from, d, 0.05), d, 0, luck, bright * 1.3);
        wires.add(d, mid(b, d, to, 0.05), to, 0, luck, bright * 1.3);
        return;
      }
      const pull = pulled.get(w.id);
      if (!pull) {
        wires.add(from, mid(a, from, to, 2 * w.sag), to, 1, luck, bright);
        return;
      }
      // From the foot of the pole up into the hands on top of it. What was lying between them comes up last.
      const ground = world.use(Ground);
      const [end, hand] = pull.second ? [from, to] : [to, from];
      const share = smoothstep(0, 0.8, pull.age / RISES);
      d.x = hand.x;
      d.z = hand.z;
      d.y = lerp(ground.height(hand.x, hand.z, hand.y) + 0.3, hand.y, share);
      mid(a, end, d, 0);
      const low = ground.height(a.x, a.z, hand.y) + 0.1;
      const jerk = Math.sin(pull.age * 5.4) * 0.35 * share * (1 - share);
      a.y = lerp(2 * low - a.y, a.y - 2 * w.sag, smoothstep(0.25, 1, pull.age / RISES)) + jerk;
      wires.add(end, a, d, 0.3, luck, bright);
    };

    const fell = (ground: GroundService, w: Strand, seed: number, luck: number, which: number): void => {
      const f = falling.get(w.id);
      for (const second of [false, true]) {
        if (!(which & (second ? 2 : 1))) continue;
        const h = hanging(ground, w, seed, second);
        if (f) drop(h, f.at, f.age, luck);
        else {
          wires.add(h.pin, h.bend, h.down, 0.35, luck, 1.15);
          wires.add(h.down, h.curl, h.end, 0, luck, 1.15);
        }
      }
    };

    /** What belongs to somebody else and is not drawn by them. */
    const strands = (world: World): Map<string, Strand> =>
      new Map(
        [...world.content(STRANDS).values()].flatMap((of) =>
          of(world).flatMap((s) => (s.drawn ? [] : [[s.id, s] as const])),
        ),
      );

    return {
      frame({ dt, alpha, world }) {
        slept = false;
        const eye = stage.camera.position;
        const { up, live, raised, seen, changes } = world.use(Telegraph);
        const state = world.state(Wires);
        const far = drawnFrom.distanceToSquared(eye) > SLACK * SLACK;
        if (far || changes !== seenAt) {
          for (const s of shelves) s.mesh.count = 0;
          for (const [i, pole] of line.poles.entries()) {
            const away = Math.hypot(pole.x - eye.x, pole.y - eye.y, pole.z - eye.z);
            const share = raised[i]!;
            for (const kind of kindsOf(pole, share))
              for (const s of shelves)
                if (s.kind === kind && away >= s.from && away <= s.to)
                  place(
                    s.mesh.instanceMatrix.array as Float32Array,
                    s.mesh.count++ * 16,
                    pole,
                    kind === 'spruce' ? share : 1,
                  );
          }
          for (const { mesh } of shelves) {
            mesh.visible = mesh.count > 0;
            mesh.instanceMatrix.needsUpdate = mesh.visible;
          }
        }
        wave(world, dt, seen, eye);

        for (const [id, f] of falling) if ((f.age += dt) > FALL) falling.delete(id);
        for (const [id, w] of pulled) if ((w.age += dt) > RISES) pulled.delete(id);
        const now = strands(world);
        const same = now.size === others.size && [...now.keys()].every((id) => others.has(id));
        others = now;
        const moves = falling.size > 0 || pulled.size > 0 || state.caught.length > 0;
        if (!far && changes === seenAt && same && !moves && !moving) return;
        if (far) drawnFrom.copy(eye);
        seenAt = changes;
        moving = moves;

        const ground = world.use(Ground);
        wires.begin();
        for (const [i, s] of line.spans.entries()) {
          const u = line.poles[s.from]!;
          if (Math.abs(u.x - eye.x) + Math.abs(u.z - eye.z) > WIRE_REACH * 1.3) continue;
          const cut = state.cut[nameOf(line, i)] ?? 0;
          for (const w of strung[i]!) {
            const bit = 1 << w.wire;
            const luck = hash2(i, w.wire, 662);
            const fresh = (live[i]! & ~s.up & bit) !== 0;
            if (up[i]! & bit) stretch(world, w, luck, fresh ? NEW : 1, alpha);
            else {
              const which = cut & bit ? 3 : (s.hangs[0] & bit ? 1 : 0) | (s.hangs[1] & bit ? 2 : 0);
              fell(ground, w, i * 8 + w.wire * 2, luck, which);
            }
          }
        }
        for (const [id, s] of others) {
          loose.delete(id);
          stretch(world, s, clamp01((hashString(id) % 97) / 97), NEW, alpha);
        }
        for (const [id, s] of loose) fell(ground, s, hashString(id) % 4096, 0.5, 3);
        wires.end();
      },
      event(e) {
        const { world } = ctx.sim;
        if (e.type === 'clock:passed') {
          slept = true;
          for (const list of [falling, pulled]) list.clear();
          return;
        }
        if (e.type === 'telegraph:joined') {
          const { span, wire, at, down } = e.data;
          if (down && !slept)
            pulled.set(strung[span]![wire]!.id, { second: line.spans[span]!.to === at, age: 0 });
          return;
        }
        if (e.type !== 'telegraph:cut') return;
        const { id, rope, x, y, z, by, craft } = e.data;
        falling.set(id, { at: vec3(x, y, z), age: 0 });
        const other = others.get(id);
        if (other) loose.set(id, other);
        const body = world.get(craft, Body);
        if (!body) return;
        // Paint and verdigris from the nose, sparks from the blades, and dust and hemp from a rope.
        const puffs = puffsFor(stage);
        const chance = (): number => puffs.chance();
        const air = windAt(vec3(), world, body.p);
        for (let n = by === 'rotor' ? 9 : 5; n > 0; n--)
          puffs.add({
            ...{ x, y, z },
            vx: body.v.x * 0.7 + (chance() - 0.5) * (by === 'rotor' ? 26 : 7),
            vy: body.v.y + (chance() - 0.2) * 5,
            vz: body.v.z * 0.7 + (chance() - 0.5) * (by === 'rotor' ? 26 : 7),
            ...{ wx: air.x, wy: 0, wz: air.z, drag: 1.4, rise: -7, speck: 1, thick: 1 },
            ...(rope
              ? {
                  ...{ size: 0.04 + chance() * 0.05, grow: 0.06, life: 0.9 + chance() * 0.9 },
                  ...{ r: 0.42, g: 0.34, b: 0.22 },
                }
              : by === 'rotor'
                ? { size: 0.05, grow: 0.03, life: 0.25 + chance() * 0.3, r: 1, g: 0.7, b: 0.4, glow: 14 }
                : {
                    size: 0.05 + chance() * 0.05,
                    grow: 0.05,
                    life: 0.8 + chance() * 0.7,
                    r: 0.2,
                    g: 0.24,
                    b: 0.16,
                  }),
          });
      },
      reset() {
        falling.clear();
        pulled.clear();
        loose.clear();
        others = new Map();
        seenAt = -1;
        drawnFrom.x = Infinity;
      },
    };
  },
});

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
