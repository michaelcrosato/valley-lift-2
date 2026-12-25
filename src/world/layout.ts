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

/**
 * The valley road, from edge to edge of the map. It keeps to the terraces above the river, and crosses the Narrows on
 * Six Arch, which is down. On both rims it turns sharply off the bridge, onto a ledge along the cliff.
 */
export const ROAD: Road = {
  what: 'road',
  width: 5.5,
  shoulder: 22,
  points: [
    [-4500, 2160],
    [-4000, 2060],
    [-3580, 1965],
    [-3180, 1890],
    [-2850, 1880],
    [-2610, 1815],
    [-2430, 1680],
    [-2265, 1520],
    [-2070, 1370],
    [-1900, 1200],
    [-1700, 760],
    [-1330, 440],
    [-1189, 395],
    [-1068, 378],
    [-982, 364],
    [-900, 345],
    [-820, 329],
    [-740, 322],
    [-660, 326],
    [-590, 337],
    [-526, 331],
    [-470, 300],
    [-426, 250],
    [-393, 193],
    [-365, 138],
    [-338, 90],
    [-312, 55],
    [-290, 38],
    [-275, 24],
    [-267, 9],
    [-265, -7],
    [-264.5, -23],
    [-257.5, -37.5],
    [-245, -46.5],
    [-230, -47.5],
    [-216.5, -41.5],
    [-204, -34],
    [-191.5, -28.5],
    [-179, -26],
    [-169.1, -27.4],
    [-160.7, -30.8],
    [-153.6, -34.5],
    [-148.1, -36.4],
    [-142.2, -35.9],
    [-136.9, -33.3, 101],
    [-133.1, -28.9, 101],
    [-127.7, -19.4, 101],
    [-117.3, -1.2, 101],
    [-95, 38, 101],
    [-73, 76.7, 101],
    [-60.4, 98.8, 101],
    [-55, 108.3, 101],
    [-52, 113.6, 101],
    [-48.4, 117.8, 101],
    [-43.5, 120.2],
    [-38.1, 120.6],
    [-32.9, 118.8],
    [-26, 114.7],
    [-17.7, 111.1],
    [-7, 109.7],
    [5, 110],
    [18, 108.6],
    [33, 104.8],
    [50, 97.6],
    [70, 87.5],
    [92, 76.5],
    [115, 64.5],
    [139, 51.5],
    [165, 37],
    [192, 20],
    [216, -3],
    [236, -29],
    [253, -60],
    [275, -97],
    [309, -134],
    [360, -169],
    [428, -196],
    [510, -229],
    [592, -261],
    [685, -277],
    [772, -279],
    [848, -299],
    [916, -352],
    [975, -430],
    [1036, -550],
    [1080, -640],
    [1190, -860],
    [1266, -905],
    [1368, -948],
    [1478, -1024],
    [1562, -1140],
    [1640, -1290],
    [1735, -1475],
    [1830, -1670],
    [1925, -1855],
    [2020, -2015],
    [2130, -2145],
    [2225, -2280],
    [2285, -2500],
    [2320, -2880],
    [2720, -3560],
    [2890, -4500],
  ],
};

/** Where shells have landed, along the line the two armies argue over. */
export const FRONT_LINE = { x0: -500, z0: -520, x1: 420, z1: 620 } as const;
