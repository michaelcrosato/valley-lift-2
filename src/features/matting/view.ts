import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
import { lerp, vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { Matting, padOf, roomOver } from './api.ts';
import { SHEETS, spotOn, type Loose } from './sheets.ts';
import { cornersOf, Laid } from './view/laid.ts';
import { bent, JUMP, Plate, ROWS } from './view/plate.ts';

/** From further off than this nobody sees one corner of a sheet. */
const REACH = 500;

interface Shown {
  readonly mesh: Mesh;
  readonly plate: Plate;
  readonly position: BufferAttribute;
  readonly normal: BufferAttribute;
}

/** Sheets of the pad that have come loose: the one that lay there is taken out of the model, and a springy one drawn. */
export default defineView({
  id: 'matting',
  order: 52,
  async create({ stage, assets, sim }) {
    const { world } = sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/larkspur.glb')]);
    const pad = padOf(world);
    const root = new Group();
    root.position.copy(siteSpot(pad, world.use(Ground).height(pad.x, pad.z)));
    root.quaternion.copy(siteQuat(pad));
    stage.scene.add(root);
    root.updateMatrixWorld();

    const camp = (file.scene.getObjectByName('camp') as Mesh<BufferGeometry>).geometry;
    const from = {
      at: camp.getAttribute('position'),
      uv: camp.getAttribute('uv'),
      colour: camp.getAttribute('color'),
      surf: camp.getAttribute('_surf'),
    };
    const known = new Map<number, readonly number[] | undefined>();
    const corners = (sheet: number): readonly number[] | undefined => {
      if (!known.has(sheet)) {
        const found = cornersOf(SHEETS[sheet]!, from.at);
        if (!found) console.warn(`The pad has no sheet number ${sheet}.`);
        known.set(sheet, found);
      }
      return known.get(sheet);
    };
    const laid = new Laid(camp, corners);
    const material = solids.material({ side: DoubleSide });
    const shadow = solids.shadow();

    const make = (l: Loose, high: number): Shown => {
      const g = new BufferGeometry();
      const many = ROWS * 2;
      const position = new BufferAttribute(new Float32Array(many * 3), 3).setUsage(DynamicDrawUsage);
      const normal = new BufferAttribute(new Float32Array(many * 3), 3).setUsage(DynamicDrawUsage);
      g.setAttribute('position', position);
      g.setAttribute('normal', normal);
      const old = corners(l.sheet);
      // Its picture, its colour and the oil on it stay on it. The model has five corners where this has more.
      const copy = (a: typeof from.uv, plain: readonly number[]): BufferAttribute => {
        const size = plain.length;
        const x = new Float32Array(many * size);
        for (let i = 0; i < ROWS; i++)
          for (const side of [0, 1])
            for (let c = 0; c < size; c++) {
              const s = i / (ROWS - 1);
              const k = (l.end > 0 ? s : 1 - s) * 4;
              const n = Math.min(3, Math.floor(k));
              const of = (m: number): number => (old ? a.getComponent(old[side * 5 + m]!, c) : plain[c]!);
              x[(i * 2 + side) * size + c] = lerp(of(n), of(n + 1), k - n);
            }
        return new BufferAttribute(x, size);
      };
      g.setAttribute('uv', copy(from.uv, [0, 0]));
      g.setAttribute('color', copy(from.colour, [0.5, 0.5, 0.5, 1]));
      g.setAttribute('_surf', copy(from.surf, [9 / 255, 0.78, 0.12, 0]));
      const index: number[] = [];
      for (let i = 0; i < ROWS - 1; i++) {
        const k = i * 2;
        // The front is the side that looks up, whichever end is the loose one.
        if (l.end > 0) index.push(k, k + 1, k + 3, k, k + 3, k + 2);
        else index.push(k, k + 3, k + 1, k, k + 2, k + 3);
      }
      g.setIndex(index);
      const { x, y, z } = spotOn(l, 0.5, 0, 0);
      g.boundingSphere = new Sphere(new Vector3(x, y, z), 2.2);
      const mesh = new Mesh(g, material);
      stage.cast(new Mesh(g, shadow), mesh, { near: true });
      root.add(mesh);
      return { mesh, position, normal, plate: new Plate(high, l.sheet) };
    };

    const shown = new Map<number, Shown>();
    const clear = (): void => {
      for (const { mesh } of shown.values()) {
        stage.drop(mesh);
        mesh.geometry.dispose();
      }
      shown.clear();
    };
    const wash = vec3();
    const spot = new Vector3();
    let was = '';
    let first = true;
    return {
      frame({ dt, world }) {
        const { loose } = world.state(Matting);
        const now = loose.map((l) => `${l.sheet} ${l.end}`).join();
        if (now !== was) {
          was = now;
          const there = new Set(loose.map((l) => l.sheet));
          laid.without(there);
          for (const [sheet, s] of shown) {
            if (there.has(sheet)) continue;
            stage.drop(s.mesh);
            s.mesh.geometry.dispose();
            shown.delete(sheet);
          }
          for (const l of loose) {
            if (shown.has(l.sheet)) continue;
            const s = make(l, first ? l.high : 0);
            if (!first) s.plate.moves = JUMP;
            shown.set(l.sheet, s);
          }
        }
        first = false;
        root.visible = stage.camera.position.distanceTo(root.position) < REACH;
        if (!root.visible) return;
        for (const l of loose) {
          const s = shown.get(l.sheet)!;
          spot.copy(spotOn(l, 1, 0, l.high)).applyMatrix4(root.matrixWorld);
          stage.wash(wash, spot.x, spot.y, spot.z);
          s.plate.frame(dt, l.high, roomOver(world, l), Math.hypot(wash.x, wash.z));
          const [z0, z1] = SHEETS[l.sheet]!.z as [number, number];
          bent(l, s.plate.high, z1 - z0, s.position.array as Float32Array, s.normal.array as Float32Array);
          s.position.needsUpdate = s.normal.needsUpdate = true;
        }
      },
      reset() {
        clear();
        laid.without(new Set());
        was = '';
        first = true;
      },
    };
  },
});
