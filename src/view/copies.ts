import type { InstancedMesh, Matrix4 } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Solids } from './solid.ts';
import type { Reach, Stage } from './stage.ts';

/**
 * Up to `most` copies of one part of a model, told anew for every picture where they are: `begin`, then `add` for each, then
 * `end`. What is of glass in that part goes with it.
 */
export class Copies {
  readonly #meshes: readonly InstancedMesh[];
  readonly #most: number;

  constructor(stage: Stage, solids: Solids, model: GLTF, part: string, most: number, reach: Reach) {
    this.#most = most;
    const clear = `${part}-glass`;
    const parts = model.scene.getObjectByName(clear) ? [part, clear] : [part];
    this.#meshes = parts.map((name) => solids.many(model, name, most, { reach }));
    for (const mesh of this.#meshes) {
      mesh.count = 0;
      stage.scene.add(mesh);
    }
  }

  begin(): void {
    for (const mesh of this.#meshes) mesh.count = 0;
  }

  add(at: Matrix4): void {
    for (const mesh of this.#meshes) {
      if (mesh.count >= this.#most) return;
      mesh.setMatrixAt(mesh.count++, at);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  end(): void {
    for (const mesh of this.#meshes) mesh.visible = mesh.count > 0;
  }
}
