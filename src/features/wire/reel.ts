import { vec3, type ContentEntry } from '#kernel/index.ts';
import { LOADS, Slung } from '#features/hook/api.ts';
import { SHAPES } from '#features/physics/api.ts';
import { REEL, Wire } from './api.ts';
import { battered } from './drum.ts';

/** How long, how wide and how high its frame is. */
const [LONG, WIDE, HIGH] = [1.36, 0.92, 1.36];

/** Where its eye is after a fall. */
const BENT = vec3(0.27, 1.46, 0);

/** A drum of telegraph wire in a frame on runners. Two men can roll it, nobody can carry it. */
export const reel: readonly ContentEntry[] = [
  SHAPES.entry(REEL, ({ ColliderDesc }) => [
    ColliderDesc.cuboid(WIDE / 2, HIGH * 0.47, 0.54)
      .setTranslation(0, HIGH * 0.52, 0)
      .setFriction(0.6),
    ...[-1, 1].map((s) =>
      ColliderDesc.cuboid(0.055, 0.045, LONG / 2)
        .setTranslation(s * 0.4, 0.045, 0)
        .setFriction(0.8),
    ),
  ]),
  LOADS.entry(REEL, {
    mass: 320,
    inertia: vec3(62, 48, 52),
    com: vec3(0, 0.66, 0),
    shape: REEL,
    feet: [-1, 1].flatMap((x) => [-1, 1].map((z) => vec3((x * WIDE) / 2, 0, (z * LONG) / 2))),
    eye: vec3(0, 1.52, 0),
    line: 6.5,
    drag: 1.3,
    look(world, load) {
      const s = world.hasState(Wire) ? world.state(Wire) : undefined;
      const turn = load === s?.drum ? -s.turned : 0;
      if (battered(world.need(load, Slung)))
        return { model: 'reel-broken', eye: BENT, parts: { 'reel-broken-drum': { turn } } };
      const table = load === s?.drum && s.top.on === 'drum';
      return { parts: { 'reel-drum': { turn }, 'reel-board': { shown: table } } };
    },
  }),
];
