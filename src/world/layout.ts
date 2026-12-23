import type { Road } from './site.ts';

/**
 * The valley as a whole: its size, its river, its road and its war. The terrain generator, the simulation and the
 * picture all read this. Where each place stands is in that place's own folder, see site.ts.
 *
 * Metres. +x east, +z south.
 */

/** The map is a square of this many metres, centred on 0,0. */
export const WORLD_SIZE = 8192;
/** Height samples along one side. */
export const HEIGHT_GRID = 2048;
export const HEIGHT_CELL = WORLD_SIZE / HEIGHT_GRID;

export interface RiverPoint {
  readonly x: number;
  readonly z: number;
  /** Half the width of the water. */
  readonly half: number;
  /** Half the width of the flat valley floor. Small numbers make a gorge. */
  readonly floor: number;
  /** Height of the water. */
  readonly level: number;
}

/** The Curlew, from the north-east mountains down past Sorrel, through the Narrows and by the camp. */
export const RIVER: readonly RiverPoint[] = [
  { x: 2750, z: -4400, half: 9, floor: 70, level: 118 },
  { x: 2620, z: -3650, half: 10, floor: 90, level: 106 },
  { x: 2180, z: -2950, half: 11, floor: 120, level: 97 },
  { x: 2080, z: -2280, half: 12, floor: 200, level: 90 },
  { x: 1580, z: -1820, half: 14, floor: 360, level: 85 },
  { x: 1390, z: -1290, half: 16, floor: 470, level: 82 },
  { x: 930, z: -960, half: 17, floor: 430, level: 80 },
  { x: 760, z: -520, half: 16, floor: 260, level: 78 },
  { x: 330, z: -330, half: 13, floor: 105, level: 74 },
  { x: 120, z: -30, half: 12, floor: 62, level: 68 },
  { x: -230, z: 90, half: 12, floor: 56, level: 61 },
  { x: -420, z: 400, half: 13, floor: 92, level: 55 },
  { x: -860, z: 560, half: 19, floor: 260, level: 51 },
  { x: -1240, z: 890, half: 25, floor: 520, level: 49 },
  { x: -1370, z: 1420, half: 27, floor: 600, level: 47 },
  { x: -1980, z: 1690, half: 27, floor: 520, level: 45 },
  { x: -2480, z: 2180, half: 28, floor: 430, level: 43 },
  { x: -3230, z: 2260, half: 30, floor: 420, level: 41 },
  { x: -4400, z: 2750, half: 32, floor: 460, level: 38 },
];

/** The valley road, from edge to edge of the map. It crosses the Narrows on Six Arch, which is down. */
export const ROAD: Road = {
  what: 'road',
  width: 5.5,
  shoulder: 22,
  points: [
    [-4500, 1990],
    [-3600, 1700],
    [-2700, 1560],
    [-1900, 1200],
    [-1700, 760],
    [-1330, 440],
    [-900, 340],
    [-560, 120],
    [-300, -90],
    [-150, -40],
    [-20, 120],
    [260, 150],
    [560, -120],
    [900, -330],
    [1080, -640],
    [1190, -860],
    [1500, -1010],
    [1840, -1290],
    [2130, -1760],
    [2240, -2280],
    [2310, -2880],
    [2720, -3560],
    [2890, -4500],
  ],
};

/** Where shells have landed, along the line the two armies argue over. */
export const FRONT_LINE = { x0: -500, z0: -520, x1: 420, z1: 620 } as const;
