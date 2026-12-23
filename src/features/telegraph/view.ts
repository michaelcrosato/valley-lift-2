import { DynamicDrawUsage, Vector3, Vector4 } from 'three';
import { add3, hash2, quat, rotate3, vec3, type Vec3 } from '#kernel/index.ts';
import { endsOf, sagOf, WIRES, type Pole, type Span } from '#world/line.ts';
import { Body, between } from '#features/physics/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import type { Reach } from '#view/stage.ts';
import { solidsFor } from '#view/solid.ts';
import { nameOf, Telegraph, Wires } from './api.ts';
import { WireMesh } from './view/wires.ts';

/** Metres at which a pole turns into its simpler shapes, and where it is too thin to draw. For high quality. */
const EDGES = [0, 48, 170, 1500] as const;
const LEVELS: readonly { name: string; shadow: Reach }[] = [
  { name: 'near', shadow: { near: true, mid: true, far: true } },
  { name: 'mid', shadow: { mid: true, far: true } },
  { name: 'far', shadow: { far: true } },
];
/** Wires are drawn this far off. */
const WIRE_REACH = 850;
/** Metres the eye can go before the lists are made again. */
const SLACK = 5;
/** Seconds a cut wire takes to come to rest. */
const FALL = 1.7;

/** A wire that has just been cut: when, and where. */
interface Falling {
  readonly span: number;
  readonly wire: number;
  readonly at: Vec3;
  age: number;
}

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
    const { treeNear, treeMid } = stage.quality;
    const closer = [0, treeNear / 80, treeMid / 260, Math.min(1.3, 0.5 + (0.5 * treeMid) / 260)];
    const edges = EDGES.map((e, i) => e * closer[i]!);

    const shelves = LEVELS.flatMap((l, i) => {
      const from = edges[i]!;
      const to = edges[i + 1]!;
      if (to <= from) return [];
      const range = new Vector4(
        from > 0 ? from * 0.86 : -2,
        from > 0 ? from * 0.93 : -1,
        to * (i === 2 ? 0.75 : 0.93),
        to,
      );
      return [false, true].map((broken) => {
        const poles = line.poles.filter((p) => p.broken === broken);
        const mesh = solids.many(
          file,
          `pole${broken ? '-broken' : ''}-${l.name}`,
          Math.max(1, poles.length),
          l.shadow,
          range,
        );
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.count = 0;
        mesh.visible = false;
        stage.scene.add(mesh);
        return { mesh, poles, from: Math.max(0, from * 0.86 - SLACK), to: to + SLACK };
      });
    });

    const place = (m: Float32Array, i: number, p: Pole): void => {
      const c = Math.cos(p.turn);
      const s = Math.sin(p.turn);
      const up = Math.sqrt(1 - p.leanX ** 2 - p.leanZ ** 2);
      const light = 0.22 * (p.luck - 0.5);
      m.set(
        [
          ...[c, -(c * p.leanX - s * p.leanZ) / up, -s, light],
          ...[p.leanX, up, p.leanZ, light],
          ...[s, -(s * p.leanX + c * p.leanZ) / up, c, light * 0.8],
          ...[p.x, p.y - 0.02, p.z, 1],
        ],
        i,
      );
    };

    const wires = new WireMesh(stage, line.spans.length * WIRES + 900);
    const falling: Falling[] = [];
    const drawnFrom = new Vector3(Infinity, 0, 0);
    let seen = -1;
    let moving = false;

    const down = (ground: GroundService, x: number, z: number): Vec3 =>
      vec3(x, ground.height(x, z) + 0.05, z);
    const hung = new Map<string, Hanging>();
    /** How a wire lies that has come down, from one of its two poles. It never changes, so it is worked out once. */
    const hanging = (ground: GroundService, s: Span, i: number, k: number, second: boolean): Hanging => {
      const key = `${i} ${k} ${second ? 1 : 0}`;
      let h = hung.get(key);
      if (h) return h;
      const ends = endsOf(line, s, k);
      const pin = ends[second ? 1 : 0];
      const other = ends[second ? 0 : 1];
      const long = Math.hypot(other.x - pin.x, other.z - pin.z) || 1;
      const dx = (other.x - pin.x) / long;
      const dz = (other.z - pin.z) / long;
      const luck = (n: number): number => hash2(i * 8 + k * 2 + (second ? 1 : 0), n, 661);
      const out = 0.7 + 2.3 * luck(1) ** 1.5;
      const aside = (luck(2) - 0.5) * 1.6;
      const x = pin.x + dx * out - dz * aside;
      const z = pin.z + dz * out + dx * aside;
      const rest = Math.min(long * 0.45, 3 + 9 * luck(3));
      const turn = (luck(4) - 0.5) * 1.9;
      const ex = x + (dx * Math.cos(turn) - dz * Math.sin(turn)) * rest;
      const ez = z + (dz * Math.cos(turn) + dx * Math.sin(turn)) * rest;
      const bow = (luck(5) - 0.5) * rest * 0.8;
      const on = down(ground, x, z);
      h = {
        pin,
        bend: vec3(
          pin.x + (x - pin.x) * 0.12,
          on.y + (pin.y - on.y) * (0.1 + 0.18 * luck(6)),
          pin.z + (z - pin.z) * 0.12,
        ),
        down: on,
        curl: down(ground, x + dx * rest * 0.55 - dz * bow, z + dz * rest * 0.55 + dx * bow),
        end: down(ground, ex, ez),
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

    return {
      frame({ dt, alpha, world }) {
        const eye = stage.camera.position;
        const { up, changes } = world.use(Telegraph);
        const state = world.state(Wires);
        const far = drawnFrom.distanceToSquared(eye) > SLACK * SLACK;
        if (far)
          for (const s of shelves) {
            let n = 0;
            for (const pole of s.poles) {
              const away = Math.hypot(pole.x - eye.x, pole.y - eye.y, pole.z - eye.z);
              if (away >= s.from && away <= s.to)
                place(s.mesh.instanceMatrix.array as Float32Array, n++ * 16, pole);
            }
            s.mesh.count = n;
            s.mesh.visible = n > 0;
            s.mesh.instanceMatrix.needsUpdate = n > 0;
          }

        for (const f of falling) f.age += dt;
        while (falling[0] && falling[0].age > FALL) falling.shift();
        const moves = falling.length > 0 || state.caught.length > 0;
        if (!far && changes === seen && !moves && !moving) return;
        if (far) drawnFrom.copy(eye);
        seen = changes;
        moving = moves;

        const ground = world.use(Ground);
        wires.begin();
        for (const [i, s] of line.spans.entries()) {
          const u = line.poles[s.from]!;
          if (Math.abs(u.x - eye.x) + Math.abs(u.z - eye.z) > WIRE_REACH * 1.3) continue;
          const cut = state.cut[nameOf(line, i)] ?? 0;
          for (let k = 0; k < WIRES; k++) {
            const bit = 1 << k;
            const luck = hash2(i, k, 662);
            if (up[i]! & bit) {
              const [from, to] = endsOf(line, s, k);
              const held = moves ? state.caught.find((w) => w.span === i && w.wire === k) : undefined;
              const body = held && world.get(held.craft, Body);
              if (held && body) {
                // Pulled tight round whatever has run into it.
                between(body, alpha, p, q);
                add3(d, rotate3(d, q, held.on), p);
                wires.add(from, mid(a, from, d, 0.05), d, 0, luck, 1.3);
                wires.add(d, mid(b, d, to, 0.05), to, 0, luck, 1.3);
              } else wires.add(from, mid(a, from, to, 2 * sagOf(s, k)), to, 1, luck);
              continue;
            }
            const f = falling.find((w) => w.span === i && w.wire === k);
            for (const second of [false, true]) {
              if (!(cut & bit) && !(s.hangs[second ? 1 : 0] & bit)) continue;
              const h = hanging(ground, s, i, k, second);
              if (f) drop(h, f.at, f.age, luck);
              else {
                wires.add(h.pin, h.bend, h.down, 0.35, luck, 1.15);
                wires.add(h.down, h.curl, h.end, 0, luck, 1.15);
              }
            }
          }
        }
        wires.end();
      },
      event(e) {
        if (e.type !== 'telegraph:cut') return;
        const { span, wire, x, y, z, by, craft } = e.data;
        falling.push({ span, wire, at: vec3(x, y, z), age: 0 });
        const body = ctx.sim.world.get(craft, Body);
        if (!body) return;
        // Paint and verdigris from the nose, sparks from the blades.
        const puffs = puffsFor(stage);
        const chance = (): number => puffs.chance();
        const air = windAt(vec3(), ctx.sim.world, body.p);
        for (let n = by === 'rotor' ? 9 : 5; n > 0; n--)
          puffs.add({
            ...{ x, y, z },
            vx: body.v.x * 0.7 + (chance() - 0.5) * (by === 'rotor' ? 26 : 7),
            vy: body.v.y + (chance() - 0.2) * 5,
            vz: body.v.z * 0.7 + (chance() - 0.5) * (by === 'rotor' ? 26 : 7),
            ...{ wx: air.x, wy: 0, wz: air.z, drag: 1.4, rise: -7, speck: 1, thick: 1 },
            ...(by === 'rotor'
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
        falling.length = 0;
        seen = -1;
        drawnFrom.x = Infinity;
      },
    };
  },
});
