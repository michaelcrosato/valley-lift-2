import { add3, copy3, copyQ, quat, rotate3, vec3, type ContentEntry, type World } from '#kernel/index.ts';
import { Craft } from '#features/flight/api.ts';
import { LOADS, Slung, type SlungData } from '#features/hook/api.ts';
import { Body, SHAPES, type BodyData } from '#features/physics/api.ts';
import { ROUND_TABLE, Table } from './api.ts';
import { HIGH, RIM } from './pose.ts';

/** How far each foot is from the middle, along both axes, and how high the ropes meet. As assets/blender/furniture.py has it. */
export const FOOT = 0.297;
const EYE = 1.32;
/** Where the eye lies while nothing pulls at it. */
const LIES = vec3(0.045, HIGH + 0.03, 0.02);
/** N from which on the ropes are straight. */
const PULLS = 60;

/** Below this nobody would put a plate on it any more. */
const BREAKS = 0.35;
export const broken = ({ condition }: Pick<SlungData, 'condition'>): boolean => condition <= BREAKS;

/**
 * A round table on a line. Its top is a wing that nobody asked for: below some 70 km/h it hangs there and sulks, and above
 * that it dances. One of its legs is from another table, and a bolt that was meant for a cart only stands so much of that.
 */
export const load: readonly ContentEntry[] = [
  SHAPES.entry(ROUND_TABLE, ({ ColliderDesc }) => [
    ColliderDesc.cylinder(0.05, RIM)
      .setTranslation(0, HIGH - 0.05, 0)
      .setFriction(0.5),
    ColliderDesc.cuboid(FOOT + 0.03, (HIGH - 0.1) / 2, FOOT + 0.03)
      .setTranslation(0, (HIGH - 0.1) / 2, 0)
      .setFriction(0.6),
  ]),
  LOADS.entry(ROUND_TABLE, {
    mass: 34,
    inertia: vec3(3.6, 5.5, 3.6),
    com: vec3(0, 0.58, 0),
    shape: ROUND_TABLE,
    feet: [-1, 1].flatMap((x) => [-1, 1].map((z) => vec3(x * FOOT, 0, z * FOOT))),
    eye: vec3(0, EYE, 0),
    line: 6,
    drag: 0.35,
    sail: { high: HIGH, wide: 2 * RIM, area: 1.2 },
    look(world, entity) {
      const slung = world.need(entity, Slung);
      if (broken(slung)) return { model: `${ROUND_TABLE}-broken`, eye: vec3(0, 0.2, 0) };
      const s = world.hasState(Table) ? world.state(Table) : undefined;
      const leg = s?.litter.find(({ load }) => load === entity)?.leg ?? s?.leg ?? true;
      const taut = slung.pull > PULLS;
      const parts = {
        [`${ROUND_TABLE}-leg`]: { shown: leg },
        [`${ROUND_TABLE}-tins`]: { shown: false },
        [`${ROUND_TABLE}-taut`]: { shown: taut },
        [`${ROUND_TABLE}-loose`]: { shown: !taut },
      };
      return taut ? { parts } : { parts, eye: LIES };
    },
  }),
];

/**
 * How fast it may toss about, radians a second, before that bolt minds, and by how much a second when it does so at so many
 * m/s through the air. The air pulls harder the faster it is, so nobody gets away with being quick about it.
 */
const MINDS = 4;
const LOOSENS = { by: 0.02, at: 25 } as const;
/** From this on it can be heard. */
export const CREAKS = 0.5;

/** How it tosses about on its line, radians a second. Turning about the line is not that. */
export const tosses = ({ w }: Pick<BodyData, 'w'>): number => Math.hypot(w.x, w.z);
/** It is in the air under a helicopter. */
export const hangs = ({ craft, up }: Pick<SlungData, 'craft' | 'up'>): boolean => craft !== null && up;

/** Seconds of dancing are what that bolt minds, and being thrown on the ground. */
export const loosens = (world: World, dt: number): void => {
  const s = world.state(Table);
  if (s.load === null || !s.leg) return;
  const slung = world.get(s.load, Slung);
  const body = world.get(s.load, Body);
  if (!slung || !body) return;
  const craft = slung.craft === null ? undefined : world.get(slung.craft, Craft);
  if (craft && slung.up)
    s.loose += dt * LOOSENS.by * Math.max(0, tosses(body) - MINDS) * (craft.read.airspeed / LOOSENS.at) ** 3;
  if (s.loose >= 1 || slung.condition < 0.8) drops(world, body);
};
/** There goes the fourth leg. */
const drops = (world: World, body: BodyData): void => {
  const s = world.state(Table);
  const p = add3(vec3(), rotate3(vec3(), body.q, vec3(FOOT, HIGH / 2, FOOT)), body.p);
  Object.assign(s, {
    leg: false,
    loose: 0,
    fell: { time: world.time, p, q: copyQ(quat(), body.q), v: copy3(vec3(), body.v) },
  });
  world.emit('table:leg', { ...p });
};
