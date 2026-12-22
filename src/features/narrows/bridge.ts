import { CROSSING } from '#world/layout.ts';
import layout from './layout.json' with { type: 'json' };

/**
 * Harrow Bridge: a stone viaduct on six arches. The two in the middle are gone. Its axes: z runs along the road, y is
 * height above the sea, the middle of the gap is 0.
 */
export const BRIDGE = { ...layout, x: CROSSING.x, z: CROSSING.z, heading: CROSSING.heading };

/** One block of it, for bumping into. */
export interface Piece {
  readonly y: number;
  readonly z: number;
  readonly size: readonly [across: number, height: number, along: number];
}

/** A spot on the bridge, in the world. */
export const inBridge = (x: number, z: number): { x: number; z: number } => {
  const c = Math.cos(BRIDGE.heading);
  const s = Math.sin(BRIDGE.heading);
  return { x: BRIDGE.x + x * c - z * s, z: BRIDGE.z + x * s + z * c };
};

const PARAPET = 1.1;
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
    block(
      p.z - BRIDGE.pier / 2,
      p.z + BRIDGE.pier / 2,
      p.base,
      p.top ?? BRIDGE.deck + PARAPET,
      BRIDGE.width + 0.8,
    ),
  ),
  ...BRIDGE.arches.flatMap((z) =>
    Array.from({ length: SLICES }, (_, i) => {
      const w = (2 * BRIDGE.radius) / SLICES;
      const at = -BRIDGE.radius + (i + 0.5) * w;
      return block(z + at - w / 2, z + at + w / 2, under(at), BRIDGE.deck + PARAPET);
    }),
  ),
  ...BRIDGE.stubs.map((s) =>
    block(s.z, s.z + s.way * s.long, under(BRIDGE.radius - s.long * 0.5), BRIDGE.deck + 0.4),
  ),
  ...BRIDGE.ends.map((e) => block(e.from, e.to, e.base, BRIDGE.deck + PARAPET)),
];
