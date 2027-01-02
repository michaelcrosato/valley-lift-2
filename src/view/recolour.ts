import { BufferAttribute, BufferGeometry, Mesh, type Object3D } from 'three';
import { dye } from './dye.ts';

type Colours = Readonly<Record<string, string>>;

/** The same shape with its cloth in other colours. Everything else about it is on the graphics card once. */
export const inColours = (g: BufferGeometry, dyed: Colours): BufferGeometry => {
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

/** A part of a model whose cloth somebody may dye while the game runs. */
export class Cloth {
  readonly #sewn: { readonly mesh: Mesh; readonly raw: BufferGeometry }[] = [];
  #dyed: Colours | undefined;

  constructor(part: Object3D) {
    part.traverse((o) => {
      if (o instanceof Mesh) this.#sewn.push({ mesh: o as Mesh, raw: o.geometry as BufferGeometry });
    });
  }

  /** Puts it into these colours, or back into its own. May be called for every picture. */
  dye(dyed: Colours | undefined): void {
    if (dyed === this.#dyed) return;
    this.#dyed = dyed;
    for (const { mesh, raw } of this.#sewn) mesh.geometry = dyed ? inColours(raw, dyed) : raw;
  }
}
