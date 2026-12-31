import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import type { Assets } from './assets.ts';
import { dye } from './dye.ts';
import { BONES, Figure, type Physique } from './figure.ts';
import { solidsFor } from './solid.ts';
import type { Stage } from './stage.ts';

/**
 * The shapes each person has (see assets/people/figure.py), and from how many pixels tall each of them is drawn. What
 * matters is how large somebody is in the picture, not how far away: the camera has a long lens for people.
 */
const LEVELS = [
  ['', 150],
  ['-mid', 30],
  ['-far', 0],
] as const;

/** Everybody there is a model of. */
export interface People {
  /** Makes somebody and puts them in the picture. `size` 1 is 1.76 m tall. `dyed` is other colours for their clothes. */
  person(name: string, size?: number, dyed?: Readonly<Record<string, string>>): Figure;
}

interface Shape {
  /** In the order of LEVELS. */
  readonly levels: readonly BufferGeometry[];
  readonly body: Physique;
}

/** The same shape in other colours. Everything else about it is on the graphics card once. */
const inColours = (g: BufferGeometry, dyed: Readonly<Record<string, string>>): BufferGeometry => {
  const other = new BufferGeometry();
  other.setIndex(g.index);
  for (const [name, a] of Object.entries(g.attributes)) other.setAttribute(name, a);
  const [colour, surf] = [g.getAttribute('color'), g.getAttribute('_surf')];
  const now = new Uint8Array(colour.count * 4);
  for (let i = 0; i < colour.count; i++)
    now.set(
      [colour.getX(i), colour.getY(i), colour.getZ(i), colour.getW(i)].map((v) => Math.round(v * 255)),
      i * 4,
    );
  const next = dye(now, (i) => surf.getX(i), dyed);
  other.setAttribute('color', new BufferAttribute(next, 4, true));
  other.boundingSphere = g.boundingSphere;
  return other;
};

const made = new WeakMap<Stage, Promise<People>>();

export const peopleFor = (stage: Stage, assets: Assets): Promise<People> => {
  let p = made.get(stage);
  if (!p) made.set(stage, (p = load(stage, assets)));
  return p;
};

const load = async (stage: Stage, assets: Assets): Promise<People> => {
  // One file a person, with everything they are seen in: "ylva" and "ylva-coat" are both in ylva.glb.
  const names = assets.names('people/');
  const [solids, files] = await Promise.all([
    solidsFor(stage, assets),
    Promise.all(names.map((n) => assets.model(n))),
  ]);
  const shapes = new Map<string, Shape>();
  for (const { scene } of files)
    for (const o of scene.children) {
      const body = o.userData as Partial<Physique>;
      if (!body.joints) continue;
      const levels = LEVELS.map(([level]) => {
        const from = scene.getObjectByName(o.name + level);
        if (!(from instanceof Mesh)) throw new Error(`There is no "${o.name}${level}" among the people.`);
        const shape = from.geometry as BufferGeometry;
        // Wherever their arms are.
        shape.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.35);
        return shape;
      });
      shapes.set(o.name, { levels, body: body as Physique });
    }

  const all = new Map<Figure, readonly Mesh[]>();
  const screen = stage.uniforms.uScreen as { readonly value: { readonly y: number } };
  stage.choose.add(() => {
    const { position: eye, projectionMatrix } = stage.camera;
    const tall = 0.5 * 1.76 * screen.value.y * projectionMatrix.elements[5];
    for (const [figure, levels] of all) {
      const { root } = figure;
      if (!root.parent) {
        all.delete(figure);
        continue;
      }
      if (!root.visible) continue;
      const pixels = (tall * root.scale.y) / Math.max(0.1, root.position.distanceTo(eye));
      const best = LEVELS.findIndex(([, least]) => pixels >= least);
      levels.forEach((m, i) => (m.visible = i === best));
    }
  });

  const dyes = new Map<string, readonly BufferGeometry[]>();
  const levelsOf = (name: string, { levels }: Shape, dyed: Readonly<Record<string, string>> | undefined) => {
    if (!dyed) return levels;
    const key = `${name} ${JSON.stringify(dyed)}`;
    let own = dyes.get(key);
    if (!own) dyes.set(key, (own = levels.map((g) => inColours(g, dyed))));
    return own;
  };

  return {
    person(name, size = 1, dyed) {
      const shape = shapes.get(name);
      if (!shape)
        throw new Error(`There is nobody called "${name}". There is: ${[...shapes.keys()].join(', ')}`);
      const levels = levelsOf(name, shape, dyed);
      const figure = new Figure(name, size, shape.body);
      const o = {
        bones: BONES,
        uniforms: { uBones: { value: figure.bones }, uRoom: { value: figure.room } },
      };
      const solid = solids.material(o);
      const shadow = solids.shadow(o);
      all.set(
        figure,
        levels.map((l, i) => {
          const mesh = new Mesh(l, solid);
          figure.root.add(mesh);
          // Nobody sees buttons and eyelashes in a shadow.
          stage.cast(new Mesh(levels[Math.max(1, i)], shadow), mesh, { near: true, mid: true });
          return mesh;
        }),
      );
      stage.scene.add(figure.root);
      return figure;
    },
  };
};
