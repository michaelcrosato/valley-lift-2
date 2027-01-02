import { vec3, type ContentEntry, type Entity, type World } from '#kernel/index.ts';
import { LOADS, Slung, type SlungData } from '#features/hook/api.ts';
import { workingOn } from '#features/jobs/api.ts';
import { Body, SHAPES, type BodyData } from '#features/physics/api.ts';
import { cowOf, Cows, DOWN, loadKind, ORDER, type Who } from './api.ts';
import { onCommon } from './places.ts';

/** The line, metres, and where it is made fast above her: the ring of a spreader that keeps the lines off her ribs. */
const LINE = 6.5;
const RING = 2.05;
/** With less than this on the line, newtons, the spreader lies on her back, and the ring on top of that so high up. */
const PULLS = 150;
const LIES = 1.42;
/** From the middle of a cow of middling size to her feet, and how high her weight sits. */
const FEET = { x: 0.2, z: 0.58 } as const;
const MIDDLE = 0.93;

export interface Slinged {
  readonly who: Who;
  readonly entity: Entity;
  readonly slung: SlungData;
  readonly body: BodyData;
}
/** The one in the sling, if there is one. */
export const slinged = (world: World): Slinged | undefined => {
  const { sling } = world.state(Cows);
  const slung = sling && world.get(sling.load, Slung);
  const body = sling && world.get(sling.load, Body);
  return sling && slung && body ? { who: sling.who, entity: sling.load, slung, body } : undefined;
};
/** She stands on her own feet, and nobody has hold of her line. */
export const loose = ({ slung }: Slinged): boolean => !slung.up && slung.stood > 0.5 && slung.craft === null;

/** Nobody lets go of a cow in the air, or of one that somebody down there is waiting for anywhere but there. */
const keeps = (world: World, load: Entity): string | undefined => {
  const slung = world.need(load, Slung);
  if (slung.up || slung.stood < 0.2) return 'cows.keeps.air';
  return workingOn(DOWN)(world) && !onCommon(world, world.need(load, Body).p) ? 'cows.keeps.here' : undefined;
};

/** Each of them is a load of her own, because no two of them weigh the same. All of them wear the same sling. */
export const slings: readonly ContentEntry[] = ORDER.flatMap((who) => {
  const { kg, size } = cowOf(who);
  const kind = loadKind(who);
  const k = kg / 12;
  const at = (x: number, y: number, z: number) => vec3(x * size, y * size, z * size);
  return [
    SHAPES.entry(kind, ({ ColliderDesc }) => [
      ColliderDesc.cuboid(0.31 * size, 0.33 * size, 0.77 * size)
        .setTranslation(0, 0.97 * size, 0)
        .setFriction(0.6),
      ColliderDesc.cuboid(0.23 * size, 0.325 * size, 0.64 * size)
        .setTranslation(0, 0.325 * size, 0)
        .setFriction(0.9),
    ]),
    LOADS.entry(kind, {
      mass: kg,
      inertia: vec3(6.5 * k * size ** 2, 5.3 * k * size ** 2, 2.1 * k * size ** 2),
      com: at(0, MIDDLE, 0),
      shape: kind,
      feet: [-1, 1].flatMap((x) => [-1, 1].map((z) => at(x * FEET.x, 0, z * FEET.z))),
      eye: at(0, RING, 0),
      line: LINE,
      drag: 1.5 * size ** 2,
      alive: true,
      keeps,
      look(world, load) {
        const taut = world.need(load, Slung).pull > PULLS;
        const parts = { 'cow-taut': { shown: taut }, 'cow-slack': { shown: !taut } };
        return { model: 'cow', size, parts, ...(!taut && { eye: at(0, LIES, 0) }) };
      },
    }),
  ];
});
