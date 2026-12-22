/**
 * Harrow Bridge: a stone viaduct on five arches. The two in the middle are gone. Its axes: z runs along the road, y is
 * height above the sea, the middle of the gap is 0.
 */
export const BRIDGE = { x: -95, z: 38, heading: 2.624, deck: 95, width: 7.4 } as const;

export interface Piece {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: readonly [number, number, number];
  readonly lean?: number;
}

export const inBridge = (x: number, z: number): { x: number; z: number } => {
  const c = Math.cos(BRIDGE.heading);
  const s = Math.sin(BRIDGE.heading);
  return { x: BRIDGE.x + x * c - z * s, z: BRIDGE.z + x * s + z * c };
};
export const PIECES: readonly Piece[] = [];
