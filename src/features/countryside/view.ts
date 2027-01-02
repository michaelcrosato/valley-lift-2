import { DynamicDrawUsage, Vector3, type InstancedMesh } from 'three';
import { clamp01, lerp, vec3 } from '#kernel/index.ts';
import { FARM_KINDS, FARM_STRIDE } from '#world/farm.ts';
import { Body } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import { shapeRange, solidsFor } from '#view/solid.ts';
import { Countryside, COVERS, SOFT, type CountrysideService, type Cover } from './api.ts';
import { FlownCloths } from './view/flown.ts';

/** What is left lying where hay has been, and what people have laid over it. Models of their own. */
const STREWN = ['haycock-strewn', 'stook-strewn'] as const;
const OVER = ['haycock-hat', 'haycock-sheet'] as const satisfies readonly `haycock-${Cover}`[];
const SHAPES = [...FARM_KINDS, ...STREWN, ...OVER] as const;
type Shape = (typeof SHAPES)[number];

/**
 * Metres at which each kind turns into its simpler shape, then into its simplest, and where it is no longer worth
 * drawing. For high quality.
 */
const REACH: Record<Shape, readonly [mid: number, far: number, gone: number]> = {
  wall: [45, 170, 1800],
  'wall-fallen': [45, 170, 1200],
  fence: [38, 120, 420],
  'fence-fallen': [38, 120, 420],
  gate: [38, 130, 600],
  barn: [85, 340, 5200],
  shelter: [75, 280, 3600],
  ruin: [75, 280, 2600],
  haycock: [42, 170, 1500],
  stook: [40, 150, 1300],
  boulder: [55, 200, 800],
  slab: [55, 200, 800],
  cairn: [45, 170, 900],
  trough: [40, 140, 600],
  wagon: [55, 200, 1400],
  scarecrow: [45, 150, 700],
  trunks: [55, 200, 1400],
  'wagon-lame': [55, 200, 1400],
  'haycock-strewn': [40, 120, 420],
  'stook-strewn': [40, 120, 420],
  'haycock-hat': [42, 170, 1500],
  'haycock-sheet': [42, 170, 1500],
};
const FIRST_OVER = SHAPES.indexOf(OVER[0]);
const HAYCOCK = FARM_KINDS.indexOf('haycock');
const STOOK = FARM_KINDS.indexOf('stook');
const IS_HAY = FARM_KINDS.map((k) => k === 'haycock' || k === 'stook');
/** Along a border only the length changes with the scale. */
const IS_BORDER = FARM_KINDS.map((k) => /^(wall|fence|gate)/.test(k));

interface Level {
  readonly name: 'near' | 'mid' | 'far';
  /** The camera can go this many metres before the lists are made again. */
  readonly slack: number;
  /** The most copies of one kind. */
  readonly most: number;
}
const LEVELS: readonly Level[] = [
  { name: 'near', slack: 3, most: 320 },
  { name: 'mid', slack: 8, most: 2400 },
  { name: 'far', slack: 30, most: Infinity },
];

/**
 * How a copy differs from the whole thing: how wide and how tall it still is, whether it has fallen over, and whether the
 * rain has spoilt it. `cloth` is for what lies over it, which is not as many colours as hay.
 */
interface Look {
  wide: number;
  tall: number;
  over: boolean;
  spoilt: boolean;
  cloth: boolean;
}
const WHOLE: Look = { wide: 1, tall: 1, over: false, spoilt: false, cloth: false };
/** Hay that has been rained on goes dark and grey, and hangs lower. */
const SPOILT = { light: -0.46, warm: -0.05, wide: 1.03, tall: 0.92 } as const;

/** Seconds in which a cloth comes down over a haycock, and how many can do so at once. */
const COMES = 0.34;
const AT_ONCE = 8;

const wind = vec3();

export default defineView({
  id: 'countryside',
  order: 45,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/countryside.glb'),
    ]);
    const { things } = ctx.sim.world.use(Countryside).farm;
    const total = new Array<number>(SHAPES.length).fill(0);
    for (let o = 3; o < things.length; o += FARM_STRIDE) total[things[o]!]!++;
    total[SHAPES.indexOf('haycock-strewn')] = Math.min(600, total[HAYCOCK]!);
    total[SHAPES.indexOf('stook-strewn')] = Math.min(600, total[STOOK]!);
    total[SHAPES.indexOf('haycock-hat')] = 160;
    total[SHAPES.indexOf('haycock-sheet')] = 4;
    const { treeNear, treeMid } = stage.quality;
    const close = treeNear / 80;
    const wide = treeMid / 260;

    interface Shelf {
      readonly mesh: InstancedMesh;
      /** Copies are wanted between these distances. */
      readonly from: number;
      readonly to: number;
      count: number;
    }
    const levels = LEVELS.map((l, i) => ({
      ...l,
      drawnFrom: new Vector3(Infinity, 0, 0),
      shelves: SHAPES.map((shape, k): Shelf | undefined => {
        const count = Math.min(total[k]!, l.most);
        const [mid, far, gone] = REACH[shape];
        const edges = [0, mid * close, far * wide, gone * Math.min(1.25, 0.45 + 0.55 * wide)];
        const from = edges[i]!;
        const to = edges[i + 1]!;
        if (count === 0 || to <= from) return undefined;
        const range = shapeRange(from, to, i === 2 ? 0.8 : 0.93);
        const mesh = solids.many(file, `${shape}-${l.name}`, count, { range });
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.count = 0;
        mesh.visible = false;
        stage.scene.add(mesh);
        return { mesh, from: Math.max(0, from * 0.86 - l.slack), to: to + l.slack, count: 0 };
      }),
    }));

    /** Cloths that are being pulled over a haycock, which are not in the lists yet. */
    const falling: { readonly i: number; readonly on: number; readonly since: number }[] = [];
    const pulled = OVER.map((shape) => {
      const mesh = solids.many(file, `${shape}-near`, AT_ONCE, { range: shapeRange(0, 700) });
      mesh.count = 0;
      mesh.visible = false;
      stage.scene.add(mesh);
      return mesh;
    });
    const flown = new FlownCloths(stage, solids, file);

    const look: Look = { ...WHOLE };
    /** Writes down which copies are at the right distance for a level, and where they stand. */
    const fill = ({ shelves }: (typeof levels)[number], eye: Vector3, now: CountrysideService): void => {
      const { left, over, spoilt } = now;
      for (const s of shelves) if (s) s.count = 0;
      const show = (shape: number, o: number, away: number, how: Readonly<Look>): void => {
        const s = shelves[shape];
        if (!s || away < s.from || away > s.to || s.count >= s.mesh.instanceMatrix.count) return;
        write(s.mesh.instanceMatrix.array as Float32Array, s.count++ * 16, o, how);
      };
      for (let o = 0, i = 0; o < things.length; o += FARM_STRIDE, i++) {
        const kind = things[o + 3]!;
        const away = Math.hypot(things[o]! - eye.x, things[o + 1]! - eye.y, things[o + 2]! - eye.z);
        const still = left[i]!;
        const on = over[i]!;
        if (still === 1 && on === 0 && spoilt[i] === 0) {
          show(kind, o, away, WHOLE);
          continue;
        }
        look.over = look.cloth = false;
        look.spoilt = spoilt[i] === 1;
        if (kind === HAYCOCK || (kind === STOOK && still === 0)) {
          // What has come down lies around the pole. It is there from the start, hidden inside what still hangs.
          look.wide = 0.4 + 0.6 * Math.sqrt(1 - still);
          look.tall = 1;
          show(FARM_KINDS.length + (kind === HAYCOCK ? 0 : 1), o, away, look);
        }
        if (still === 0 && IS_HAY[kind]) continue;
        look.over = still === 0;
        look.wide = kind === HAYCOCK ? 0.45 + 0.55 * still : 1;
        look.tall = kind === HAYCOCK ? 0.25 + 0.75 * still : 1;
        if (look.spoilt) {
          look.wide *= SPOILT.wide;
          look.tall *= SPOILT.tall;
        }
        show(kind, o, away, look);
        if (on === 0 || falling.some((f) => f.i === i)) continue;
        look.cloth = true;
        show(FIRST_OVER + on - 1, o, away, look);
      }
      for (const s of shelves) {
        if (!s) continue;
        const { mesh, count } = s;
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, count * 16);
        mesh.instanceMatrix.needsUpdate = count > 0;
      }
    };

    const write = (m: Float32Array, i: number, o: number, how: Readonly<Look>): void => {
      const kind = things[o + 3]!;
      const border = IS_BORDER[kind]!;
      const hay = IS_HAY[kind]!;
      const luck = things[o + 7]!;
      // A wall looks the same from both sides, so half of the pieces are turned round and the eye finds no pattern.
      const round = border && luck < 0.5 ? -1 : 1;
      const turn = things[o + 4]!;
      const c = Math.cos(turn) * round;
      const s = Math.sin(turn) * round;
      const scale = things[o + 5]! * how.wide;
      const rise = things[o + 6]! * round;
      const second = (luck * 7.31) % 1;
      const third = (luck * 23.7) % 1;
      const tall = (border ? 1 : things[o + 5]! * (hay ? 0.86 + 0.28 * second : 1)) * how.tall;
      const deep = border ? 1 : scale;
      // Hay settles to one side as it dries. Something that has fallen over lies on its back.
      const lean = hay ? 0.13 : 0;
      const up = how.over ? 0.1 : 1;
      const back = how.over ? 0.995 : 0;
      const spoilt = how.spoilt && !how.cloth;
      const light = (how.cloth ? 0.16 : hay ? 0.34 : 0.2) * (third - 0.5) + (spoilt ? SPOILT.light : 0);
      const warm = (how.cloth ? 0.04 : hay ? 0.12 : 0.06) * (second - 0.5) + (spoilt ? SPOILT.warm : 0);
      m[i] = c * scale;
      m[i + 1] = rise * scale;
      m[i + 2] = -s * scale;
      m[i + 3] = light + warm;
      m[i + 4] = (lean * (second - 0.5) + back * s) * tall;
      m[i + 5] = up * tall;
      m[i + 6] = (lean * (third - 0.5) + back * c) * tall;
      m[i + 7] = light;
      m[i + 8] = s * deep * up;
      m[i + 9] = -back * deep;
      m[i + 10] = c * deep * up;
      m[i + 11] = light - warm;
      m[i + 12] = things[o]!;
      m[i + 13] = things[o + 1]! + (how.over ? 0.16 : 0);
      m[i + 14] = things[o + 2]!;
      m[i + 15] = 1;
    };

    /** Held together over the top of it at first, it opens on its way down. */
    const pull = (left: Float32Array, time: number): void => {
      for (const mesh of pulled) mesh.count = 0;
      for (const f of falling) {
        const mesh = pulled[f.on - 1]!;
        if (mesh.count >= AT_ONCE) continue;
        const k = clamp01((time - f.since) / COMES);
        const still = left[f.i]!;
        look.cloth = true;
        look.over = look.spoilt = false;
        look.wide = (0.45 + 0.55 * still) * lerp(0.45, 1, k * k);
        look.tall = 0.25 + 0.75 * still;
        const m = mesh.instanceMatrix.array as Float32Array;
        const at = mesh.count++ * 16;
        write(m, at, f.i * FARM_STRIDE, look);
        m[at + 13]! += 0.62 * (1 - k) * (1 + k);
      }
      for (const mesh of pulled) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
      }
    };

    const puffs = puffsFor(stage);
    const chance = (): number => puffs.chance();
    const share = puffs.max / 900;
    /** The last change of the hay that is in the picture. */
    let seen = -1;

    return {
      frame({ world, dt }) {
        const now = world.use(Countryside);
        const { changes } = now;
        const eye = stage.camera.position;
        const lies = falling.findIndex((f) => world.time - f.since < COMES);
        const ends = falling.splice(0, lies < 0 ? falling.length : lies).length > 0;
        pull(now.left, world.time);
        flown.frame(world, dt);
        const anew = changes !== seen || ends;
        seen = changes;
        for (const l of levels) {
          if (!anew && l.drawnFrom.distanceToSquared(eye) < l.slack * l.slack) continue;
          l.drawnFrom.copy(eye);
          fill(l, eye, now);
        }
      },
      event(e) {
        const { time } = ctx.sim.world;
        if (e.type === 'countryside:covered')
          falling.push({ i: e.data.i, on: COVERS.indexOf(e.data.what) + 1, since: time });
        else if (e.type === 'countryside:bared') flown.add(e.data.what, e.data.x, e.data.y, e.data.z, time);
        if (e.type !== 'countryside:loose') return;
        const { what, x, y, z, lost, hit, craft } = e.data;
        const b = ctx.sim.world.get(craft, Body);
        const soft = SOFT[what];
        if (!b || !soft || stage.camera.position.distanceToSquared(b.p) > 250_000) return;
        windAt(wind, ctx.sim.world, b.p);
        const away = Math.hypot(x - b.p.x, z - b.p.z) || 1;
        const ox = (x - b.p.x) / away;
        const oz = (z - b.p.z) / away;
        const n = lost * soft.mass * 4.4 * share;
        for (let i = Math.floor(n + chance()); i > 0; i--) {
          const a = chance() * 6.283;
          const r = soft.wide * (0.3 + 0.7 * chance());
          const kind = chance();
          const grey = 0.6 + 0.5 * chance();
          // Hay that is blown off flies away from the rotor. Hay that is run into goes along with the skids.
          const go = hit ? 0.35 + 0.55 * chance() : 0;
          const out = hit ? 0 : 2 + 5 * chance();
          puffs.add({
            x: x + Math.cos(a) * r,
            y: y + soft.tall * (0.15 + 0.85 * chance()),
            z: z + Math.sin(a) * r,
            vx: b.v.x * go + ox * out + (chance() - 0.5) * 4,
            vy: Math.max(0, b.v.y * go) + 0.6 + 3.2 * chance(),
            vz: b.v.z * go + oz * out + (chance() - 0.5) * 4,
            wx: wind.x * 0.8,
            wy: 0,
            wz: wind.z * 0.8,
            ...(kind < 0.62
              ? { size: 0.12 + 0.3 * chance() ** 2, grow: 0.34, speck: 3, thick: 0.95, drag: 1.2, rise: -2.4 }
              : kind < 0.93
                ? { size: 0.14 + 0.16 * chance(), grow: 0.16, speck: 2, thick: 0.95, drag: 1, rise: -2.8 }
                : { size: 0.5, grow: 2.6, thick: 0.14, drag: 0.9, rise: 0.3 }),
            life: 1.4 + 2.2 * chance(),
            r: 0.46 * grey,
            g: 0.36 * grey,
            b: 0.17 * grey,
          });
        }
      },
      reset() {
        falling.length = 0;
        flown.clear();
        seen = -1;
      },
    };
  },
});
