/** Surfaces of view/solid.ts that can be dyed: cloth, leather and oilskin. Hair and skin keep their colour. */
const WORN = new Set([12, 23, 24]);
/** How much lighter or darker than its colour a corner may be, for the folds and the wear in it. */
const SHADES = [0.25, 2.2] as const;
/** How far beside a colour it may lie, as a share of it, before it is another one. */
const BESIDE = 0.1;

type Rgb = readonly [r: number, g: number, b: number];
const rgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * The colours of a model with some of them changed: `dyed` says from which to which, as "#rrggbb". A model has its colours
 * at its corners, lighter here and darker there, and every shade of one becomes the same shade of the other. `colours` has
 * four numbers a corner, 0 to 255, and `surf` says on which surface that corner lies, 0 to 1, as the first of its four.
 */
export const dye = (
  colours: Uint8Array,
  surf: (corner: number) => number,
  dyed: Readonly<Record<string, string>>,
): Uint8Array => {
  const vats = Object.entries(dyed).map(([from, to]) => ({ from: rgb(from), to: rgb(to) }));
  const out = colours.slice();
  for (let i = 0; i < colours.length; i += 4) {
    if (!WORN.has(Math.round(surf(i / 4) * 255))) continue;
    const c = [colours[i]! / 255, colours[i + 1]! / 255, colours[i + 2]! / 255] as const;
    let best: { readonly to: Rgb; readonly shade: number } | undefined;
    let least = BESIDE;
    for (const { from, to } of vats) {
      const shade =
        (c[0] * from[0] + c[1] * from[1] + c[2] * from[2]) / (from[0] ** 2 + from[1] ** 2 + from[2] ** 2);
      const off =
        Math.hypot(c[0] - shade * from[0], c[1] - shade * from[1], c[2] - shade * from[2]) /
        Math.hypot(shade * from[0], shade * from[1], shade * from[2]);
      if (off >= least || shade < SHADES[0] || shade > SHADES[1]) continue;
      best = { to, shade };
      least = off;
    }
    if (best) best.to.forEach((v, k) => (out[i + k] = Math.min(255, Math.round(v * best.shade * 255))));
  }
  return out;
};
