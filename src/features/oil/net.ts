import {
  clamp01,
  lerp,
  sub3,
  unrotate3,
  vec3,
  type ContentEntry,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { hookOf, LOADS, Slung, type Part, type SlungData } from '#features/hook/api.ts';
import { Body, SHAPES, type BodyData } from '#features/physics/api.ts';
import { DRUM, DRUMS, Oil, OIL } from './api.ts';

/** Metres above the ground: the lids of the drums, the ring of the net while it lies on them, and once it is drawn up. */
const LID = 0.885;
const LIES = 0.935;
const DRAWN = 1.86;
const LINE = 6.5;
/** Below this share the part above the lids is a heap of rope, and nothing that is being pulled up. */
const HEAP = 0.12;
/** From the middle of the net to the outside of the drums, and what it weighs itself. */
const HALF = 0.59;
const ROPE = 18;
/** Where the end of its line lies once it is open and flat on the ground, in its own axes. */
const LOOSE: Vec3 = { x: 1.5, y: 0.03, z: -1.35 };

export interface Net {
  readonly entity: Entity;
  readonly slung: SlungData;
  readonly body: BodyData;
}
export const netOf = (world: World): Net | undefined => {
  const { net } = world.state(Oil);
  const slung = net === null ? undefined : world.get(net, Slung);
  const body = net === null ? undefined : world.get(net, Body);
  return net === null || !slung || !body ? undefined : { entity: net, slung, body };
};
/** It stands somewhere, and nobody has hold of its line. */
export const loose = ({ slung }: Net): boolean => !slung.up && slung.stood > 0.5 && slung.craft === null;
/** How many of its drums have not run out. A dent does no harm. */
export const whole = ({ condition }: Pick<SlungData, 'condition'>): number =>
  Math.ceil(condition * DRUMS - 1e-6);

/** How far a hook that is there, seen from the net, has drawn it up: 0 is not at all, 1 is as far as it goes. */
export const drawn = ({ x, y, z }: Vec3): number =>
  clamp01((y - Math.sqrt(Math.max(0, LINE ** 2 - x * x - z * z)) - LID) / (DRAWN - LID));

const pulled = (world: World, load: Entity): number => {
  const { craft, up } = world.need(load, Slung);
  if (craft === null) return 0;
  const { p, q } = world.need(load, Body);
  const hook = up ? undefined : hookOf(vec3(), world, craft);
  return hook ? drawn(unrotate3(hook, q, sub3(hook, hook, p))) : 1;
};

/** Four drums on their ends in a net. Nothing pulls at it at first, and its upper half lies on their lids. */
export const net: readonly ContentEntry[] = [
  SHAPES.entry(OIL, ({ ColliderDesc }) => [
    ColliderDesc.cuboid(HALF, 0.44, HALF).setTranslation(0, 0.445, 0).setFriction(0.7),
  ]),
  LOADS.entry(OIL, {
    mass: DRUMS * DRUM + ROPE,
    inertia: vec3(137, 175, 137),
    com: vec3(0, 0.45, 0),
    shape: OIL,
    feet: [-1, 1].flatMap((x) => [-1, 1].map((z) => vec3(x * HALF, 0, z * HALF))),
    eye: vec3(0, DRAWN, 0),
    line: LINE,
    drag: 1.4,
    look(world, load) {
      const slung = world.need(load, Slung);
      const leaks = whole(slung) < DRUMS;
      const s = world.hasState(Oil) ? world.state(Oil) : undefined;
      if (load === s?.net && s.unload?.open) {
        const { left, empty } = s.unload;
        const parts: Record<string, Part> = { 'oil-open-pool': { shown: leaks } };
        for (let i = 0; i < DRUMS; i++)
          parts[`oil-open-${i}`] = { shown: left.includes(i) || empty.includes(i) };
        return { model: 'oil-open', eye: LOOSE, parts };
      }
      const up = pulled(world, load);
      const heap = up < HEAP;
      return {
        eye: vec3(0, Math.max(LIES, lerp(LID, DRAWN, up)), 0),
        parts: {
          'oil-top': { tall: up, shown: !heap },
          'oil-loose': { shown: heap },
          'oil-pool': { shown: leaks && slung.stood > 0 },
        },
      };
    },
  }),
];
