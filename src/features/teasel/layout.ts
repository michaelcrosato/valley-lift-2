import { awnings, boxes, type Block, type Thing } from '#features/places/api.ts';
import layout from './layout.json' with { type: 'json' };

const LOOSE = new Set(['wood', 'sledge']);

/** The colours they have, and undyed cloth. */
export const DYES = {
  /** The roots of madder, and what is left in the vat afterwards. */
  madder: '#a8402f',
  rose: '#c98a7c',
  weld: '#d3a83a',
  /** Weld first, then woad. */
  green: '#6c7f3c',
  /** The leaves of woad, twice in the vat and once. */
  woad: '#3f618c',
  sky: '#87a3ba',
  raw: '#ddd5c2',
} as const;
export type Dye = keyof typeof DYES;

/** A length of cloth, hooked into a frame or laid on the grass. In the place's own axes, `turn` as everywhere. */
export interface Length {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly long: number;
  readonly cloth: Dye;
}

export const things: readonly Thing[] = layout.things;
export const { spots, beds, freight } = layout;
export const roofs = awnings(layout.roofs);
export const frames = layout.frames as readonly Length[];
export const strips = layout.strips as readonly Length[];

/** How high the upper bar of a frame is, and how high the lower one. In between is the width of their loom. */
export const RAILS = { high: 1.72, low: 0.62 } as const;
/** Metres from one post of a frame to the next. */
export const BAY = 2;

/** So many metres of a frame are one box, because the hill goes up under it and a box does not. */
const PIECE = 3.5;
const pieces = ({ x, z, turn, long }: Length): Block[] => {
  const a = (turn * Math.PI) / 180;
  const n = Math.round(long / PIECE);
  return Array.from({ length: n }, (_, i) => {
    const far = ((i + 0.5) / n - 0.5) * long;
    return {
      kind: 'prop',
      x: x + far * Math.sin(a),
      z: z - far * Math.cos(a),
      turn,
      size: [0.24, RAILS.high, long / n],
    };
  });
};
export const solids = [
  ...boxes(things, (what) => (LOOSE.has(what) ? 'prop' : 'building')),
  ...frames.flatMap(pieces),
];
