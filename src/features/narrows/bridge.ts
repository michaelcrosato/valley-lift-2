import { fromSite, type Site } from '#world/site.ts';
import type { Floor } from '#features/ground/api.ts';
import type { Wall } from '#features/people/api.ts';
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

/** Where Ylva keeps watch. */
export const POST = {
  ...inBridge(layout.post.x, layout.post.z),
  y: ROAD,
  heading: site.heading + (layout.post.turn * Math.PI) / 180,
};

/** How tall a parapet is, how thick, and how far its middle is from the middle of the road. */
const PARAPET = { tall: 1.1, thick: 0.5, off: layout.width / 2 - 0.1 };
const SLICES = 10;

const block = (from: number, to: number, base: number, top: number, wide: number = BRIDGE.width): Piece => ({
  y: (base + top) / 2,
  z: (from + to) / 2,
  size: [wide, top - base, Math.abs(to - from)],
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
  ...BRIDGE.parapets.flatMap((p) =>
    [-1, 1].map((side) => ({
      ...block(p.from, p.to, ROAD, BRIDGE.deck + PARAPET.tall, PARAPET.thick),
      x: side * PARAPET.off,
    })),
  ),
];

/** What stands on the road. */
export const THINGS: readonly Piece[] = layout.things.map(({ x, z, turn, size: [w = 1, h = 1, l = 1] }) => ({
  ...{ x, y: ROAD + h / 2, z, turn },
  size: [w, h, l],
}));

/** What is left of the road, to stand on and to land on. */
export const FLOOR: readonly Floor[] = layout.floors.map(({ from, to }) => ({
  ...inBridge(0, (from + to) / 2),
  ...{ y: ROAD, heading: site.heading, wide: layout.width, long: to - from, kind: 'gravel' },
}));

/** So wide is the nothing beside the road, for people who look for a way. Metres. */
const NOTHING = 8;
const wall = (x: number, z: number, wide: number, long: number, turn = 0): Wall => ({
  ...inBridge(x, z),
  ...{ wide, long, heading: site.heading + (turn * Math.PI) / 180 },
});
/** What people on the bridge walk round: the things on it, the parapets, and above all the edges. */
export const EDGES: readonly Wall[] = [
  ...[-1, 1].map((side) => wall(side * (PARAPET.off - PARAPET.thick / 2 + NOTHING / 2), -5, NOTHING, 194)),
  wall(0, 0.6, 2 * NOTHING, 2 * 23),
  ...THINGS.map(({ x = 0, z, size: [wide, , long], turn }) => wall(x, z, wide, long, turn)),
];
