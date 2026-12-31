import { TAU } from '#kernel/index.ts';
import { arc, curve, Mould, type P, type Shape, type Stuff } from '#view/mould.ts';
import { STRAPPED } from '../pose.ts';

/**
 * A bicycle that somebody of nineteen has built out of what others had thrown away: a frame that one can step through, two
 * wheels that are not a pair, a mudguard from another one, and a coat of the paint that was left over from the shop's
 * shutters. Metres, with its middle on the ground between the wheels, and looking along -z.
 */
export const WHEEL = 0.35;
export const HUBS = { front: [0, WHEEL, -0.6], back: [0, WHEEL, 0.5] } as const;
/** Where the cranks go round. */
const CRANKS: P = [0, 0.28, 0.06];
/** The two ends of the tube that the bar turns in. */
export const HEAD = { low: [0, 0.74, -0.452], high: [0, 0.92, -0.3845] } as const;
/** Where the stand is hinged. */
export const HINGE: P = [-0.035, 0.27, 0.11];
/** The middle of the bell. */
export const BELL: P = [-0.125, 1.056, -0.408];

const BLUE: Stuff = { colour: '#4d7694', surf: 0, rough: 0.34 };
const CREAM: Stuff = { colour: '#cdc3aa', surf: 0, rough: 0.5 };
const STEEL: Stuff = { colour: '#c9cbca', surf: 1, rough: 0.3, metal: 0.95 };
const DULL: Stuff = { colour: '#a39c90', surf: 1, rough: 0.48, metal: 0.85 };
const IRON: Stuff = { colour: '#565550', surf: 4, rough: 0.6, metal: 0.6 };
const RUBBER: Stuff = { colour: '#2b2927', surf: 11, rough: 0.85 };
const GRIPS: Stuff = { colour: '#4a3a2c', surf: 11, rough: 0.8 };
const LEATHER: Stuff = { colour: '#6d452a', surf: 23, rough: 0.5 };
const WEB: Stuff = { colour: '#8d7e58', surf: 12, rough: 0.95 };
const TAPE: Stuff = { colour: '#b9b3a2', surf: 12, rough: 0.9 };
const LENS: Stuff = { colour: '#e9e6d6', surf: 0, rough: 0.12 };

/** Both of what there is on either side. */
const both = (make: (side: -1 | 1) => void): void => {
  make(-1);
  make(1);
};

const frame = (): Shape => {
  const m = new Mould();
  const seat: P = [0, 0.76, 0.226];
  m.tube([HEAD.low, HEAD.high], 0.02, 10, BLUE);
  m.tube(
    curve(
      [
        [0, 0.875, -0.4],
        [0, 0.68, -0.205],
        [0, 0.52, -0.04],
        [0, 0.47, 0.126],
      ],
      5,
    ),
    0.0135,
    8,
    BLUE,
  );
  m.tube(curve([[0, 0.765, -0.443], [0, 0.56, -0.24], [0, 0.36, -0.08], CRANKS], 5), 0.0155, 8, BLUE);
  m.tube([CRANKS, seat], 0.0145, 8, BLUE);
  m.tube(
    [
      [0, 0.742, 0.22],
      [0, 0.768, 0.229],
    ],
    0.0185,
    8,
    STEEL,
  );
  m.tube([seat, [0, 0.885, 0.269]], 0.0125, 8, STEEL);
  both((s) => {
    m.tube(
      [
        [s * 0.028, 0.281, 0.09],
        [s * 0.056, 0.345, 0.485],
      ],
      0.009,
      7,
      BLUE,
    );
    m.tube(
      [
        [s * 0.014, 0.725, 0.214],
        [s * 0.056, 0.355, 0.485],
      ],
      0.0075,
      7,
      BLUE,
    );
    m.box([s * 0.056, 0.35, 0.5], [0.006, 0.036, 0.05], BLUE);
    // The carrier: a rail and what holds it up on either side.
    m.tube(
      [
        [s * 0.055, 0.748, 0.29],
        [s * 0.058, 0.752, 0.68],
      ],
      0.0055,
      6,
      IRON,
    );
    m.tube(
      [
        [s * 0.06, 0.352, 0.51],
        [s * 0.057, 0.75, 0.6],
      ],
      0.0045,
      6,
      IRON,
    );
    m.tube(
      [
        [s * 0.055, 0.748, 0.29],
        [s * 0.013, 0.72, 0.215],
      ],
      0.0045,
      6,
      IRON,
    );
    // What holds the back mudguard.
    m.tube(
      [
        [s * 0.058, 0.35, 0.5],
        [s * 0.028, 0.43, 0.852],
      ],
      0.0025,
      4,
      STEEL,
    );
  });
  for (const z of [0.33, 0.43, 0.53, 0.63])
    m.tube(
      [
        [-0.056, 0.75, z],
        [0.056, 0.75, z],
      ],
      0.004,
      5,
      IRON,
    );
  m.strip(arc(HUBS.back, 0.372, -0.12, 3.5, 22), 0.056, 0.012, BLUE);

  // A case over the chain, so that a skirt or a guard's trousers stay out of it.
  const round = (z: number, y: number, r: number, from: number): [number, number][] =>
    Array.from({ length: 9 }, (_, i) => {
      const a = from + (Math.PI * i) / 8;
      return [y + r * Math.cos(a), z + r * Math.sin(a)];
    });
  m.plate([...round(0.5, 0.35, 0.045, 0), ...round(0.06, 0.28, 0.086, Math.PI)], 0.064, 0.082, BLUE);

  // Cranks and pedals, as they come to rest.
  m.tube(
    [
      [-0.074, CRANKS[1], CRANKS[2]],
      [0.1, CRANKS[1], CRANKS[2]],
    ],
    0.012,
    8,
    STEEL,
  );
  both((s) => {
    const a = 0.5;
    const [y, z] = [CRANKS[1] + s * 0.165 * Math.sin(a), CRANKS[2] - s * 0.165 * Math.cos(a)];
    const x = s < 0 ? -0.078 : 0.1;
    m.tube(
      [
        [x, CRANKS[1], CRANKS[2]],
        [x + s * 0.008, y, z],
      ],
      [
        [0.006, 0.013],
        [0.005, 0.01],
      ],
      6,
      STEEL,
      [0, 0.6, 0.8],
    );
    m.box([x + s * 0.06, y, z], [0.09, 0.022, 0.066], RUBBER);
    m.box([x + s * 0.06, y, z], [0.094, 0.01, 0.03], STEEL);
  });

  // The saddle, on two springs.
  m.tube(
    [...[0.12, 0.135, 0.19, 0.25, 0.3, 0.35, 0.385].map((z, i): P => [0, 0.9 + 0.004 * i, z])],
    [
      [0.01, 0.006],
      [0.021, 0.017],
      [0.028, 0.021],
      [0.055, 0.021],
      [0.083, 0.02],
      [0.092, 0.018],
      [0.06, 0.008],
    ],
    12,
    LEATHER,
  );
  both((s) => {
    m.tube(
      [
        [s * 0.012, 0.885, 0.16],
        [s * 0.02, 0.868, 0.27],
        [s * 0.05, 0.866, 0.34],
      ],
      0.0035,
      5,
      STEEL,
    );
    m.tube(
      Array.from({ length: 22 }, (_, i): P => {
        const w = (i / 7) * TAU;
        return [s * 0.05 + 0.014 * Math.cos(w), 0.866 + 0.0019 * i, 0.345 + 0.014 * Math.sin(w)];
      }),
      0.0028,
      4,
      STEEL,
    );
  });
  // A red eye behind.
  m.tube(
    [
      [0, 0.6, 0.782],
      [0, 0.6, 0.795],
    ],
    [
      [0.02, 0.02],
      [0.014, 0.014],
    ],
    10,
    { colour: '#a3261b', surf: 0, rough: 0.15 },
  );
  return m.done();
};

/** What turns with the bar, but for the wheel: the fork, its mudguard, and a lamp that has not worked for years. */
const fork = (): Shape => {
  const m = new Mould();
  m.box([0, 0.722, -0.459], [0.115, 0.026, 0.036], STEEL, 0.36);
  both((s) => {
    m.tube(
      curve(
        [
          [s * 0.05, 0.722, -0.459],
          [s * 0.052, 0.52, -0.532],
          [s * 0.052, WHEEL, -0.6],
        ],
        4,
      ),
      [...Array.from({ length: 9 }, (_, i): [number, number] => [0.0115 - i * 0.0005, 0.0125 - i * 0.0006])],
      7,
      BLUE,
    );
    m.tube(
      [
        [s * 0.054, WHEEL, -0.6],
        [s * 0.026, 0.38, -0.236],
      ],
      0.0025,
      4,
      STEEL,
    );
  });
  m.strip(arc(HUBS.front, 0.373, 0.95, 3.3, 16), 0.054, 0.012, CREAM);
  m.tube(
    [
      [0, 0.83, -0.42],
      [0, 0.836, -0.462],
    ],
    0.006,
    5,
    STEEL,
  );
  m.tube(
    [
      [0, 0.848, -0.436],
      [0, 0.846, -0.45],
      [0, 0.84, -0.49],
      [0, 0.838, -0.507],
    ],
    [
      [0.008, 0.008],
      [0.025, 0.025],
      [0.037, 0.037],
      [0.039, 0.039],
    ],
    12,
    STEEL,
  );
  m.tube(
    [
      [0, 0.838, -0.506],
      [0, 0.8375, -0.511],
    ],
    [
      [0.035, 0.035],
      [0.024, 0.024],
    ],
    12,
    LENS,
  );
  return m.done();
};

/** The bar with its grips, and a bell. */
const bar = (): Shape => {
  const m = new Mould();
  m.tube(
    [
      [0, 0.915, -0.386],
      [0, 0.995, -0.356],
      [0, 1.012, -0.41],
    ],
    0.0115,
    8,
    STEEL,
  );
  m.box([0, 1.014, -0.414], [0.034, 0.034, 0.034], STEEL);
  const half: P[] = [
    [0.1, 1.026, -0.412],
    [0.21, 1.042, -0.362],
    [0.278, 1.022, -0.235],
    [0.29, 0.99, -0.07],
  ];
  const mirrored = half.map(([x, y, z]): P => [-x, y, z]).reverse();
  m.tube(curve([...mirrored, [0, 1.014, -0.414], ...half], 4), 0.0105, 8, STEEL);
  both((s) => {
    m.tube(
      [
        [s * 0.2865, 1.002, -0.145],
        [s * 0.291, 0.987, -0.058],
      ],
      0.0165,
      9,
      GRIPS,
    );
    m.tube(
      curve(
        [
          [s * 0.273, 1.014, -0.225],
          [s * 0.263, 0.995, -0.17],
          [s * 0.266, 0.968, -0.07],
        ],
        3,
      ),
      0.0042,
      5,
      STEEL,
    );
  });
  const [x, y, z] = BELL;
  m.tube(
    [
      [x, y - 0.026, z],
      [x, y - 0.014, z],
      [x, y - 0.012, z],
      [x, y - 0.002, z],
      [x, y + 0.008, z],
      [x, y + 0.013, z],
    ],
    [
      [0.006, 0.006],
      [0.006, 0.006],
      [0.029, 0.029],
      [0.028, 0.028],
      [0.017, 0.017],
      [0.002, 0.002],
    ],
    14,
    STEEL,
    [0, 0, 1],
  );
  m.tube(
    [
      [x, y - 0.009, z + 0.02],
      [x - 0.004, y - 0.006, z + 0.042],
    ],
    0.0035,
    5,
    STEEL,
  );
  return m.done();
};

/** A wheel round its own hub. No two of his are alike. */
const wheel = (rim: Stuff): Shape => {
  const m = new Mould();
  const [r, thick] = [WHEEL - 0.018, 0.018];
  const O: P = [0, 0, 0];
  const line = Array.from({ length: 11 }, (_, i): [number, number] => {
    const a = (i / 10) * TAU;
    return [r - thick * Math.cos(a), -thick * Math.sin(a)];
  });
  m.spin(O, line, 40, RUBBER);
  m.spin(
    O,
    [
      [0.32, 0.014],
      [0.306, 0.01],
      [0.306, -0.01],
      [0.32, -0.014],
    ],
    40,
    rim,
  );
  m.spin(
    O,
    [
      [0.004, -0.058],
      [0.012, -0.056],
      [0.012, -0.036],
      [0.026, -0.034],
      [0.026, -0.03],
      [0.014, -0.026],
      [0.014, 0.026],
      [0.026, 0.03],
      [0.026, 0.034],
      [0.012, 0.036],
      [0.012, 0.056],
      [0.004, 0.058],
    ],
    12,
    STEEL,
  );
  return m.done();
};
/** Only somebody who stands near it sees them. */
const spokes = (): Shape => {
  const m = new Mould();
  const MANY = 28;
  for (let i = 0; i < MANY; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const a = (i / MANY) * TAU;
    // They cross each other on their way to the rim.
    const b = a + (i % 4 < 2 ? 0.85 : -0.85);
    m.tube(
      [
        [side * 0.031, 0.024 * Math.sin(b), 0.024 * Math.cos(b)],
        [0, 0.308 * Math.sin(a), 0.308 * Math.cos(a)],
      ],
      0.00125,
      3,
      STEEL,
    );
  }
  return m.done();
};

/** Hangs from its hinge. */
const stand = (): Shape =>
  new Mould()
    .tube(
      curve(
        [
          [0, 0, 0],
          [-0.03, -0.13, -0.005],
          [-0.115, -0.25, -0.012],
        ],
        3,
      ),
      0.0075,
      6,
      STEEL,
    )
    .tube(
      [
        [-0.113, -0.249, -0.012],
        [-0.14, -0.256, -0.012],
      ],
      0.0085,
      6,
      RUBBER,
    )
    .done();

/** After the first one that ended in the river he has not much left to build with. */
const tape = (): Shape => {
  const m = new Mould();
  m.tube(
    [
      [0, 0.592, -0.112],
      [0, 0.545, -0.066],
    ],
    0.0165,
    8,
    TAPE,
  );
  m.tube(
    [
      [0, 0.655, -0.337],
      [0, 0.6, -0.28],
    ],
    0.0185,
    8,
    TAPE,
  );
  m.tube(
    [
      [0, 0.6, 0.171],
      [0, 0.66, 0.191],
    ],
    0.0172,
    8,
    TAPE,
  );
  m.tube(
    [
      [0.056, 0.752, 0.45],
      [0.057, 0.752, 0.5],
    ],
    0.0085,
    6,
    TAPE,
  );
  return m.done();
};

/** A strap round two pipes that both go the way it looks. Each has a middle, across and up, and so much room around it. */
const strap = (
  z: number,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): Shape => {
  const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
  // Where it leaves the wider one for the other.
  const off = Math.acos((a[2] - b[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]));
  const bend = ([x, y, r]: typeof a, from: number, to: number): P[] =>
    Array.from({ length: 9 }, (_, i) => {
      const w = way + from + ((to - from) * i) / 8;
      return [x + r * Math.cos(w), y + r * Math.sin(w), z];
    });
  const ring = [...bend(a, off, TAU - off), ...bend(b, -off, off)];
  const path = [...ring, ring[0]!];
  const m = new Mould();
  m.tube(
    path,
    path.map(() => [0.0022, 0.0175]),
    4,
    WEB,
    [0, 0, 1],
  );
  // The buckle, and the end that is left over.
  const [from, to] = [ring[ring.length - 1]!, ring[0]!];
  const at: P = [from[0] * 0.7 + to[0] * 0.3, from[1] * 0.7 + to[1] * 0.3 + 0.004, z];
  m.box(at, [0.042, 0.007, 0.046], STEEL);
  m.tube(
    [at, [at[0] - 0.06, at[1] + 0.012, z + 0.004], [at[0] - 0.1, at[1] - 0.03, z + 0.01]],
    [
      [0.002, 0.015],
      [0.002, 0.015],
      [0.002, 0.014],
    ],
    4,
    WEB,
    [0, 0, 1],
  );
  return m.done();
};
/** Something of the helicopter's, in the axes of what is strapped to it. */
const there = (x: number, y: number, r: number): [number, number, number] => [
  x - STRAPPED.x,
  y - STRAPPED.y,
  r,
];
/** Round the skid and the front wheel, and round the leg behind it and what the back wheel hangs in. */
export const STRAPS = [-0.2, 0.92] as const;

export const shapes = (): Record<
  'frame' | 'fork' | 'bar' | 'front' | 'back' | 'spokes' | 'stand' | 'tape' | 'first' | 'second',
  Shape
> => {
  const [first, second] = STRAPS;
  return {
    ...{ frame: frame(), fork: fork(), bar: bar(), stand: stand(), tape: tape() },
    ...{ front: wheel(DULL), back: wheel(STEEL), spokes: spokes() },
    first: strap(first - STRAPPED.z, there(-1.15, -1.7, 0.053), [0, 0.054, 0.027]),
    second: strap(second - STRAPPED.z, there(-1.05, -1.36, 0.048), [0, 0.33, 0.064]),
  };
};
