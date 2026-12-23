import { DynamicDrawUsage, Vector3, Vector4, type InstancedMesh } from 'three';
import { FARM_KINDS, FARM_STRIDE, farmOf, type FarmKind } from '#world/farm.ts';
import { defineView } from '#view/feature.ts';
import type { Reach } from '#view/stage.ts';
import { solidsFor } from '#view/solid.ts';

/**
 * Metres at which each kind turns into its simpler shape, then into its simplest, and where it is no longer worth
 * drawing. For high quality.
 */
const REACH: Record<FarmKind, readonly [mid: number, far: number, gone: number]> = {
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
};
/** Along a border only the length changes with the scale. */
const BORDER = /^(wall|fence|gate)/;

interface Level {
  readonly name: 'near' | 'mid' | 'far';
  /** The camera can go this many metres before the lists are made again. */
  readonly slack: number;
  readonly shadow: Reach;
  /** The most copies of one kind. */
  readonly most: number;
}
const LEVELS: readonly Level[] = [
  { name: 'near', slack: 3, shadow: { near: true, mid: true, far: true }, most: 320 },
  { name: 'mid', slack: 8, shadow: { mid: true, far: true }, most: 2400 },
  { name: 'far', slack: 30, shadow: { far: true }, most: Infinity },
];

export default defineView({
  id: 'countryside',
  order: 45,
  async create({ stage, assets }) {
    const [solids, file] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/countryside.glb'),
    ]);
    const { things } = farmOf(stage.land.terrain);
    const total = new Map<number, number>();
    for (let o = 3; o < things.length; o += FARM_STRIDE)
      total.set(things[o]!, (total.get(things[o]!) ?? 0) + 1);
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
      shelves: FARM_KINDS.map((kind, k): Shelf | undefined => {
        const count = Math.min(total.get(k) ?? 0, l.most);
        const [mid, far, gone] = REACH[kind];
        const edges = [0, mid * close, far * wide, gone * Math.min(1.25, 0.45 + 0.55 * wide)];
        const from = edges[i]!;
        const to = edges[i + 1]!;
        if (count === 0 || to <= from) return undefined;
        // A simpler shape is all there before the finer one starts to go.
        const range = new Vector4(
          from > 0 ? from * 0.86 : -2,
          from > 0 ? from * 0.93 : -1,
          to * (i === 2 ? 0.8 : 0.93),
          to,
        );
        const mesh = solids.many(file, `${kind}-${l.name}`, count, l.shadow, range);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.count = 0;
        mesh.visible = false;
        stage.scene.add(mesh);
        return { mesh, from: Math.max(0, from * 0.86 - l.slack), to: to + l.slack, count: 0 };
      }),
    }));

    /** Writes down which copies are at the right distance for a level, and where they stand. */
    const fill = ({ shelves }: (typeof levels)[number], eye: Vector3): void => {
      for (const s of shelves) if (s) s.count = 0;
      for (let o = 0; o < things.length; o += FARM_STRIDE) {
        const kind = things[o + 3]!;
        const s = shelves[kind];
        if (!s) continue;
        const x = things[o]!;
        const y = things[o + 1]!;
        const z = things[o + 2]!;
        const away = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        if (away < s.from || away > s.to || s.count >= s.mesh.instanceMatrix.count) continue;
        write(s.mesh.instanceMatrix.array as Float32Array, s.count++ * 16, o);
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

    const write = (m: Float32Array, i: number, o: number): void => {
      const border = BORDER.test(FARM_KINDS[things[o + 3]!]!);
      const luck = things[o + 7]!;
      // A wall looks the same from both sides, so half of the pieces are turned round and the eye finds no pattern.
      const round = border && luck < 0.5 ? -1 : 1;
      const turn = things[o + 4]!;
      const c = Math.cos(turn) * round;
      const s = Math.sin(turn) * round;
      const scale = things[o + 5]!;
      const rise = things[o + 6]! * round;
      const second = (luck * 7.31) % 1;
      const third = (luck * 23.7) % 1;
      const soft = SOFT.has(things[o + 3]!);
      const tall = border ? 1 : soft ? scale * (0.86 + 0.28 * second) : scale;
      const deep = border ? 1 : scale;
      // Hay settles to one side as it dries.
      const lean = soft ? 0.13 : 0;
      const light = (soft ? 0.34 : 0.2) * (third - 0.5);
      const warm = (soft ? 0.12 : 0.06) * (second - 0.5);
      m[i] = c * scale;
      m[i + 1] = rise * scale;
      m[i + 2] = -s * scale;
      m[i + 3] = light + warm;
      m[i + 4] = lean * (second - 0.5) * tall;
      m[i + 5] = tall;
      m[i + 6] = lean * (third - 0.5) * tall;
      m[i + 7] = light;
      m[i + 8] = s * deep;
      m[i + 9] = 0;
      m[i + 10] = c * deep;
      m[i + 11] = light - warm;
      m[i + 12] = things[o]!;
      m[i + 13] = things[o + 1]!;
      m[i + 14] = things[o + 2]!;
      m[i + 15] = 1;
    };

    return {
      frame() {
        const eye = stage.camera.position;
        for (const l of levels) {
          if (l.drawnFrom.distanceToSquared(eye) < l.slack * l.slack) continue;
          l.drawnFrom.copy(eye);
          fill(l, eye);
        }
      },
    };
  },
});

const SOFT = new Set([FARM_KINDS.indexOf('haycock'), FARM_KINDS.indexOf('stook')]);
