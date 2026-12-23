/** How much work the picture may cost. Everything that trades looks for speed is in this table. */
export interface Quality {
  readonly id: 'low' | 'medium' | 'high' | 'ultra';
  /** Screen pixels per CSS pixel, at most. */
  readonly maxPixelRatio: number;
  /** Edge smoothing samples. */
  readonly samples: number;
  /** Side of one shadow map. There are three. */
  readonly shadowSize: number;
  /** Side of the cloud picture. */
  readonly cloudSize: number;
  readonly cloudSteps: number;
  /** Width and height of one slice of the haze volume. */
  readonly air: readonly [number, number];
  /** Terrain detail: how many of its own widths away a tile splits. */
  readonly terrainReach: number;
  /** Pixels along one side of the ground textures. */
  readonly groundSize: number;
  readonly anisotropy: number;
  /** Metres to which trees are solid models, then simpler models, before they become pictures. */
  readonly treeNear: number;
  readonly treeMid: number;
  /** Metres of grass around the camera, and metres between tufts. */
  readonly grassReach: number;
  readonly grassStep: number;
  /** Steps when the river looks for reflections of its banks. */
  readonly waterSteps: number;
  /** How many lamps can light what is around them at once. */
  readonly lamps: number;
  readonly bloom: boolean;
  /** Looks at the picture for every spot that is smeared by speed. */
  readonly smear: number;
}

export const QUALITY: Record<Quality['id'], Quality> = {
  low: {
    id: 'low',
    maxPixelRatio: 1,
    samples: 0,
    shadowSize: 1024,
    cloudSize: 512,
    cloudSteps: 60,
    air: [24, 14],
    terrainReach: 1.9,
    groundSize: 512,
    anisotropy: 1,
    treeNear: 0,
    treeMid: 60,
    grassReach: 0,
    grassStep: 1,
    waterSteps: 0,
    lamps: 6,
    bloom: false,
    smear: 0,
  },
  medium: {
    id: 'medium',
    maxPixelRatio: 1,
    samples: 4,
    shadowSize: 1024,
    cloudSize: 1280,
    cloudSteps: 90,
    air: [32, 18],
    terrainReach: 2.4,
    groundSize: 512,
    anisotropy: 2,
    treeNear: 45,
    treeMid: 150,
    grassReach: 34,
    grassStep: 0.55,
    waterSteps: 8,
    lamps: 9,
    bloom: true,
    smear: 6,
  },
  high: {
    id: 'high',
    maxPixelRatio: 1.5,
    samples: 4,
    shadowSize: 2048,
    cloudSize: 2048,
    cloudSteps: 140,
    air: [48, 28],
    terrainReach: 2.8,
    groundSize: 1024,
    anisotropy: 4,
    treeNear: 80,
    treeMid: 260,
    grassReach: 58,
    grassStep: 0.42,
    waterSteps: 14,
    lamps: 12,
    bloom: true,
    smear: 8,
  },
  ultra: {
    id: 'ultra',
    maxPixelRatio: 2,
    samples: 4,
    shadowSize: 4096,
    cloudSize: 2560,
    cloudSteps: 200,
    air: [64, 36],
    terrainReach: 3.4,
    groundSize: 1024,
    anisotropy: 8,
    treeNear: 130,
    treeMid: 420,
    grassReach: 85,
    grassStep: 0.36,
    waterSteps: 20,
    lamps: 16,
    bloom: true,
    smear: 12,
  },
};
