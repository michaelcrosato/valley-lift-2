/**
 * Where things are in this part of the valley. The terrain generator, the simulation and the picture all read this
 * file, so a landing pad is flat, solid and drawn in the same place.
 *
 * Metres. +x east, +z south. Headings are compass radians, clockwise from north.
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

/** The Varrow, from the north-east mountains down past Fennick, through the Narrows and by the camp. */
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

export interface Site {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Which way the site faces. Local +z points back from its front. */
  readonly heading: number;
  /** Flat out to here, then eased into the hill by `blend`. */
  readonly radius: number;
  readonly blend: number;
  /** Ground height, chosen above the river so nothing floods. */
  readonly ground: number;
  /** Bare, worn earth out to here. */
  readonly worn: number;
}

export const SITES = {
  larkspur: {
    id: 'larkspur',
    x: -880,
    z: 1080,
    heading: 0.78,
    radius: 62,
    blend: 90,
    ground: 61.5,
    worn: 30,
  },
  fennick: { id: 'fennick', x: 1120, z: -930, heading: 3.5, radius: 78, blend: 110, ground: 87.5, worn: 20 },
} as const satisfies Record<string, Site>;

/** The valley road. It crosses the Narrows on Harrow Bridge, which is down. */
export const ROAD: readonly { readonly x: number; readonly z: number }[] = [
  { x: -3600, z: 1700 },
  { x: -2700, z: 1560 },
  { x: -1900, z: 1200 },
  { x: -1700, z: 760 },
  { x: -1330, z: 440 },
  { x: -900, z: 340 },
  { x: -560, z: 120 },
  { x: -300, z: -90 },
  { x: -150, z: -40 },
  { x: -20, z: 120 },
  { x: 260, z: 150 },
  { x: 560, z: -120 },
  { x: 900, z: -330 },
  { x: 1080, z: -640 },
  { x: 1190, z: -860 },
  { x: 1500, z: -1010 },
  { x: 1840, z: -1290 },
  { x: 2360, z: -1700 },
  { x: 2700, z: -2400 },
];

/** A dirt track from the camp up to nothing much, and down to where the road used to be served by a ford. */
export const TRACK: readonly { readonly x: number; readonly z: number }[] = [
  { x: -860, z: 1105 },
  { x: -800, z: 1180 },
  { x: -640, z: 1240 },
  { x: -420, z: 1180 },
  { x: -250, z: 960 },
  { x: -120, z: 640 },
  { x: -60, z: 380 },
  { x: -20, z: 120 },
];

/** Where Harrow Bridge crosses the Narrows. Nothing grows within `clear` metres of it. */
export const CROSSING = { x: -95, z: 38, heading: 2.624, half: 104, clear: 8.5 } as const;

/** Where shells have landed, along the line the two armies argue over. */
export const FRONT_LINE = { x0: -500, z0: -520, x1: 420, z1: 620 } as const;

/** Direction toward the sun this morning, as compass heading and height above the horizon. */
export const MORNING_SUN = { heading: 2.02, elevation: 0.36 } as const;

/** Turns a spot measured from a site's middle, in the site's own axes, into a place in the world. */
export const fromSite = (
  s: { x: number; z: number; heading: number },
  x: number,
  z: number,
): { x: number; z: number } => {
  const c = Math.cos(s.heading);
  const k = Math.sin(s.heading);
  return { x: s.x + x * c - z * k, z: s.z + x * k + z * c };
};

/** The landing pads, from the middle of their sites in the site's own axes. */
export const PADS = {
  larkspur: { x: 0, z: 0, radius: 9 },
  fennick: { x: 0, z: 0, radius: 11 },
} as const;
