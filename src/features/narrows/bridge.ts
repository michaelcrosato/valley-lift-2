import type { Vec3 } from '#kernel/index.ts';
import { fromSite, type Site } from '#world/site.ts';
import type { Floor } from '#features/ground/api.ts';
import type { Post, Wall } from '#features/people/api.ts';
import layout from './layout.json' with { type: 'json' };
import file from './site.json' with { type: 'json' };

const site: Site = file;

/**
 * Six Arch: a stone viaduct with four arches. It had six. Nobody has had the heart to change the name. Its axes: z runs
 * along the road, y is height above the sea, the middle of the gap is 0.
 */
export const BRIDGE = { ...layout, x: site.x, z: site.z, heading: site.heading };

/** How high one stands on it: the road is a hand higher than the stone. */
export const ROAD = layout.deck + 0.05;

/** One block of it, for bumping into. `turn` is degrees clockwise from above. */
export interface Piece {
  readonly x?: number;
  readonly y: number;
  readonly z: number;
  readonly turn?: number;
  readonly size: readonly [across: number, height: number, along: number];
}

/** A spot on the bridge, in the world. */
export const inBridge = (x: number, z: number): { x: number; z: number } => fromSite(BRIDGE, x, z);

const DEGREE = Math.PI / 180;
/** Somewhere to stand on it. `turn` is degrees clockwise from above: with 0 one looks along the road to Ylva's side. */
export const onRoad = (x: number, z: number, turn = 0): Post => ({
  ...inBridge(x, z),
  y: ROAD,
  heading: site.heading + turn * DEGREE,
});

/** Where Ylva keeps watch. */
export const POST = onRoad(layout.post.x, layout.post.z, layout.post.turn);

/** How tall a parapet is, how thick, and how far its middle is from the middle of the road. */
const PARAPET = { tall: 1.1, thick: 0.5, off: layout.width / 2 - 0.1 };
const SLICES = 10;

/** The two sides of the gap: hers is the one with Ylva on it. Nobody has been on the far one for four years. */
export type Bank = 'hers' | 'far';
/** Where the road breaks off on either side, along the bridge. */
export const BREAKS: Readonly<Record<Bank, number>> = {
  hers: Math.max(...layout.floors.filter((f) => f.to < 0).map((f) => f.to)),
  far: Math.min(...layout.floors.filter((f) => f.from > 0).map((f) => f.from)),
};
/** An iron arm on top of a parapet: where a wire is made fast on it, and where one stands to do that. */
export interface Arm {
  readonly at: Vec3;
  readonly stand: Post;
}
/** All of them on each side of the gap, the one at the gap first. */
export const ARMS: Readonly<Record<Bank, readonly Arm[]>> = (() => {
  const { side, up, pins, far, hers } = layout.brackets;
  // The wire goes to the bell nearest to the road.
  const pin = PARAPET.off - Math.max(...pins);
  const arm = (z: number): Arm => ({
    at: { ...inBridge(side * pin, z), y: layout.deck + PARAPET.tall + up },
    stand: onRoad(side * (PARAPET.off - 0.78), z, side * 90),
  });
  return { far: far.map(arm), hers: hers.map(arm) };
})();
/** Those at the gap. */
export const BRACKETS: Readonly<Record<Bank, Arm>> = { far: ARMS.far[0]!, hers: ARMS.hers[0]! };

const block = (from: number, to: number, base: number, top: number, wide: number = BRIDGE.width): Piece => ({
  y: (base + top) / 2,
  z: (from + to) / 2,
  size: [wide, top - base, Math.abs(to - from)],
});

/**
 * Something that follows the bends where the road turns off the bridge, as short straight pieces: `wide` metres of it,
 * with the middle `off` metres to the outside of the middle of the road.
 */
const round = (
  upTo: 'to' | 'land',
  off: number,
  wide: number,
): { x: number; z: number; turn: number; size: readonly [wide: number, long: number] }[] =>
  layout.bends.flatMap((b) => {
    const step = b[upTo] / 4;
    const r = b.radius + off;
    const side = Math.sign(b.x);
    return Array.from({ length: 4 }, (_, i) => {
      const a = (i + 0.5) * step;
      return {
        x: b.x - side * r * Math.cos(a * DEGREE),
        z: b.z + side * r * Math.sin(a * DEGREE),
        turn: -a,
        size: [wide, 2 * (r + wide / 2) * Math.tan((step / 2) * DEGREE)] as const,
      };
    });
  });

/** Underside of an arch, metres along from its middle. */
const under = (dz: number): number =>
  BRIDGE.deck - BRIDGE.crown - BRIDGE.radius + Math.sqrt(Math.max(0, BRIDGE.radius ** 2 - dz ** 2));

/** The bridge as blocks. There is room to fly under the arches that still stand. */
export const PIECES: readonly Piece[] = [
  ...BRIDGE.piers.map((p) =>
    block(p.z - BRIDGE.pier / 2, p.z + BRIDGE.pier / 2, p.base, p.top ?? ROAD, BRIDGE.width + 0.8),
  ),
  ...BRIDGE.arches.flatMap((z) =>
    Array.from({ length: SLICES }, (_, i) => {
      const w = (2 * BRIDGE.radius) / SLICES;
      const at = -BRIDGE.radius + (i + 0.5) * w;
      return block(z + at - w / 2, z + at + w / 2, under(at), ROAD);
    }),
  ),
  ...BRIDGE.stubs.map((s) => block(s.z, s.z + s.way * s.long, under(BRIDGE.radius - s.long * 0.5), ROAD)),
  ...BRIDGE.ends.map((e) => block(e.from, e.to, e.base, ROAD)),
  ...round('land', 0, BRIDGE.width).map(({ size: [wide, long], ...at }) => ({
    ...at,
    y: ROAD - 2,
    size: [wide, 4, long] as const,
  })),
  ...BRIDGE.parapets.map((p) => ({
    ...block(p.from, p.to, ROAD, BRIDGE.deck + PARAPET.tall, PARAPET.thick),
    x: p.side * PARAPET.off,
  })),
  ...round('to', -PARAPET.off, PARAPET.thick).map(({ size: [wide, long], ...at }) => ({
    ...at,
    y: BRIDGE.deck + PARAPET.tall / 2,
    size: [wide, PARAPET.tall, long] as const,
  })),
];

/** What stands on the road. */
export const THINGS: readonly Piece[] = layout.things.map(({ x, z, turn, size: [w = 1, h = 1, l = 1] }) => ({
  ...{ x, y: ROAD + h / 2, z, turn },
  size: [w, h, l],
}));

/** How high the top of a parapet is, and how far its middle is from the middle of the road. */
export const COPING = { y: layout.deck + PARAPET.tall, off: PARAPET.off, wide: PARAPET.thick } as const;

/** What is left of the road, to stand on and to land on, and the tops of its parapets: as wide as one skid needs. */
export const FLOOR: readonly Floor[] = [
  ...layout.floors.map(({ from, to }) => ({
    ...{ x: 0, y: ROAD, z: (from + to) / 2, turn: 0 },
    size: [layout.width, to - from] as const,
  })),
  ...round('land', 0, layout.width).map((r) => ({ ...r, y: ROAD })),
  ...layout.parapets.map((p) => ({
    ...{ x: p.side * COPING.off, y: COPING.y, z: (p.from + p.to) / 2, turn: 0 },
    size: [COPING.wide, Math.abs(p.to - p.from)] as const,
  })),
].map(({ x, y, z, turn, size: [wide, long] }) => ({
  ...inBridge(x, z),
  ...{ y, heading: site.heading + turn * DEGREE, wide, long, kind: 'gravel' },
}));

/** So wide is the nothing beside the road, for people who look for a way. Metres. */
const NOTHING = 8;
const wall = (x: number, z: number, wide: number, long: number, turn = 0): Wall => ({
  ...inBridge(x, z),
  ...{ wide, long, heading: site.heading + turn * DEGREE },
});
const drop = (...at: Parameters<typeof wall>): Wall => ({ ...wall(...at), drop: true });
/** From the middle of the road to the middle of the nothing beside it. */
const BESIDE = PARAPET.off - PARAPET.thick / 2 + NOTHING / 2;
/**
 * What people on the bridge walk round: the things on it, the parapets, and above all the edges. On the outside of a
 * bend the wall goes on as far as the rock, on the inside it turns with the road.
 */
export const EDGES: readonly Wall[] = [
  ...layout.bends.flatMap((b, i) => {
    const side = Math.sign(b.x);
    return [[side, b.z] as const, [-side, layout.ends[i]!.rock] as const].map(([x, end]) =>
      drop(x * BESIDE, end / 2, NOTHING, Math.abs(end)),
    );
  }),
  ...round('to', -BESIDE, NOTHING).map(({ x, z, turn, size: [wide, long] }) => drop(x, z, wide, long, turn)),
  drop(0, 0.6, 2 * NOTHING, 2 * 23),
  ...THINGS.map(({ x = 0, z, size: [wide, , long], turn }) => wall(x, z, wide, long, turn)),
];
