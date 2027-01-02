/** What a shape from mould.ts must be, whatever it shows. */
import type { Shape } from '#view/mould.ts';

/** What is wrong with its numbers: nothing, if all is well. */
export const faults = (s: Shape): string[] => {
  const n = s.position.length / 3;
  const out: string[] = [];
  const many = { normal: 3, uv: 2, color: 4, surf: 4 } as const;
  for (const [name, k] of Object.entries(many) as [keyof typeof many, number][])
    if (s[name].length !== n * k) out.push(`${name} for ${s[name].length / k} corners, not ${n}`);
  if (s.index.reduce((most, i) => Math.max(most, i), 0) !== n - 1) out.push('corners that nothing uses');
  for (const name of ['position', 'normal', 'uv', 'color', 'surf'] as const)
    if (!s[name].every((v) => Number.isFinite(v))) out.push(`${name} is not a number`);
  for (let i = 0; i < n; i++)
    if (Math.abs(Math.hypot(...s.normal.slice(i * 3, i * 3 + 3)) - 1) > 1e-3) {
      out.push(`normal ${i} is not one long`);
      break;
    }
  return out;
};

/** How many of its faces are seen from the side its normals say, and how many from the other. */
export const sides = (s: Shape): { readonly right: number; readonly wrong: number } => {
  let [right, wrong] = [0, 0];
  for (let i = 0; i < s.index.length; i += 3) {
    const corner = (k: number): number[] => {
      const at = s.index[i + k]! * 3;
      return Array.from(s.position.slice(at, at + 3));
    };
    const [a, b, c] = [corner(0), corner(1), corner(2)];
    const [u, v] = [b.map((x, k) => x - a[k]!), c.map((x, k) => x - a[k]!)];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    if (Math.hypot(...n) < 1e-9) continue;
    const to = [0, 1, 2].map((k) =>
      [0, 1, 2].reduce((sum, m) => sum + s.normal[s.index[i + m]! * 3 + k]!, 0),
    );
    if (n.reduce((sum, x, k) => sum + x * to[k]!, 0) >= 0) right++;
    else wrong++;
  }
  return { right, wrong };
};
