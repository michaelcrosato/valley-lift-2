import { hash2 } from '#kernel/index.ts';
import { CLOTH, Mould, type Corner, type P, type Shape, type Stuff } from '#view/mould.ts';
import { BAY, DYES, RAILS, type Length } from '../layout.ts';

/** How high the hill is there, in the place's own axes, from the middle of its green. */
export type Hill = (x: number, z: number) => number;

const TIMBER = { surf: 14, rough: 0.86 } as const;
const POST: Stuff = { colour: '#8b8071', ...TIMBER };
const RAIL: Stuff = { colour: '#9b907f', ...TIMBER };
const STONE: Stuff = { colour: '#8d897f', surf: 17, rough: 0.95 };
const cloth = (l: Length): Stuff => ({ colour: DYES[l.cloth], surf: 12, rough: 0.93 });

/** Metres from one corner of cloth to the next along it. */
const STEP = 0.5;
/** Half the width of what they weave, and how far it lies above the ground. Grass holds it up. */
const HALF = 0.72;
const LIES = 0.045;
/** How far cloth hangs through between two hooks, and how often there is one. */
const SCALLOP = 0.018;
const HOOKS = 1;

/** Places along something, `far` metres from its middle and `side` to its right. */
const along = ({ x, z, turn }: Length) => {
  const a = (turn * Math.PI) / 180;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  return (far: number, side = 0): { readonly x: number; readonly z: number } => ({
    x: x + far * s + side * c,
    z: z - far * c + side * s,
  });
};
const steps = (long: number, step: number): number[] => {
  const n = Math.max(1, Math.round(long / step));
  return Array.from({ length: n + 1 }, (_, i) => (i / n - 0.5) * long);
};

/** Posts in the ground, and two bars full of small hooks along them. They stay out in any weather. */
export const frameShape = (all: readonly Length[], hill: Hill): Shape => {
  const m = new Mould();
  for (const f of all) {
    const at = along(f);
    const posts = steps(f.long, BAY).map((far) => {
      const p = at(far);
      return { ...p, y: hill(p.x, p.z) };
    });
    posts.forEach(({ x, y, z }, i) => {
      // Nobody has cut them all to the same length.
      const top = RAILS.high + 0.07 + 0.09 * hash2(i, Math.round(f.x * 10), 3);
      m.tube(
        [
          [x, y - 0.35, z],
          [x, y + top, z],
        ],
        0.058,
        5,
        POST,
      );
    });
    for (const up of [RAILS.high, RAILS.low])
      m.tube(
        posts.map(({ x, y, z }): P => [x, y + up, z]),
        posts.map(() => [0.028, 0.042] as const),
        4,
        RAIL,
      );
  }
  return m.done();
};

/** The cloth between the bars, as tight as a drum. One sees it from both sides. */
export const stretched = (all: readonly Length[], hill: Hill): Shape => {
  const m = new Mould();
  for (const f of all) {
    const at = along(f);
    const a = (f.turn * Math.PI) / 180;
    const out: P = [Math.cos(a), 0, Math.sin(a)];
    const inset = 0.16;
    for (const way of [1, -1]) {
      const n: P = [out[0] * way, 0, out[2] * way];
      const rows = steps(f.long - 2 * inset, STEP / 2).map((far) => {
        const p = at(far, 0.034 * way);
        // The bars run straight from post to post, whatever the ground does in between.
        const bay = (far + f.long / 2) / BAY;
        const [q0, q1] = [Math.floor(bay), Math.floor(bay) + 1].map((k) => {
          const q = at(Math.min(k * BAY, f.long) - f.long / 2);
          return hill(q.x, q.z);
        }) as [number, number];
        const y = q0 + (q1 - q0) * (bay - Math.floor(bay));
        const slack = SCALLOP * Math.abs(Math.sin((far / HOOKS) * Math.PI));
        return [0, 0.35, 0.7, 1].map((k): Corner => {
          const low = RAILS.low + 0.03 + slack;
          const high = RAILS.high - 0.03 - slack;
          return { p: [p.x, y + low + (high - low) * k, p.z], n, u: far, v: low + (high - low) * k };
        });
      });
      m.sheet(rows, { ...cloth(f), flag: CLOTH });
    }
  }
  return m.done();
};

/** Cloth on the grass, for the sun to bleach it or fix what is in it, with a stone on every corner. */
export const laid = (all: readonly Length[], hill: Hill): Shape => {
  const m = new Mould();
  all.forEach((s, i) => {
    const at = along(s);
    const lies = (far: number, side: number): number => {
      const { x, z } = at(far, side);
      return hill(x, z) + LIES + 0.022 * hash2(Math.round(far * 4), Math.round(side * 4) + 17 * i, 5);
    };
    const across = [-HALF, -HALF / 3, HALF / 3, HALF];
    const rows = steps(s.long, STEP).map((far) =>
      across.map((side): Corner => {
        const { x, z } = at(far, side);
        const e = 0.4;
        const [ax, bx, az, bz] = [hill(x - e, z), hill(x + e, z), hill(x, z - e), hill(x, z + e)];
        const n = Math.hypot(ax - bx, 2 * e, az - bz);
        return {
          p: [x, lies(far, side), z],
          n: [(ax - bx) / n, (2 * e) / n, (az - bz) / n],
          u: side,
          v: far,
        };
      }),
    );
    m.sheet(rows, cloth(s));
    for (const [far, side] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      const luck = hash2(i * 4 + far, side + 2, 7);
      const [f, w] = [far * (s.long / 2 - 0.12), side * (HALF - 0.1)];
      const { x, z } = at(f, w);
      const r = 0.075 + 0.045 * luck;
      m.box([x, lies(f, w) + r * 0.55, z], [r * 2, r * 1.3, r * 1.7], STONE, 0.5 * luck);
    }
  });
  return m.done();
};
